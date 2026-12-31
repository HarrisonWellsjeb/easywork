import { timingSafeEqual } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, mkdirSync, statSync } from 'node:fs'
import { basename, dirname, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { buildTbCaseUrl } from '@easywork/shared'
import { isMain } from './main'
import Fastify, { type FastifyInstance } from 'fastify'
import cors from '@fastify/cors'
import multipart from '@fastify/multipart'
import { loadHubConfig, type HubConfig } from './config'
import { composeDefectUrl, createHubStore, attachmentDir, type HubStore } from './store'
import { parseVisibility, RUN_ID_RE, validateE2eReport, validatePackageRecord } from './validate'
import { createLog, type Logger } from './util/log'

/** 附件扩展名 → content-type（落库为通用类型时的预览兜底）。 */
const EXT_CONTENT_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  webm: 'video/webm',
  json: 'application/json',
  har: 'application/json',
  txt: 'text/plain; charset=utf-8',
  log: 'text/plain; charset=utf-8',
  pdf: 'application/pdf',
}

/** 钉钉用户身份（/contact/users/me 校验成功后的结果）。 */
export interface DingtalkMe {
  unionId: string
  nick: string
  /** 钉钉头像 URL；接口未返回时为空串（展示端降级首字符） */
  avatarUrl: string
}

export interface ConsoleDeps {
  store?: HubStore
  log?: Logger
  /** 校验上报人钉钉 token → 用户身份；返回 null = token 无效。缺省直调钉钉官方 API */
  dingtalkMe?: (token: string) => Promise<DingtalkMe | null>
}

/** 用钉钉用户 accessToken 调官方 /contact/users/me（与 MCP login-dingtalk 同款调用）。 */
const dingtalkMeDefault = async (token: string): Promise<DingtalkMe | null> => {
  const res = await fetch('https://api.dingtalk.com/v1.0/contact/users/me', {
    headers: { 'x-acs-dingtalk-access-token': token },
  })
  if (!res.ok) return null
  const me = (await res.json()) as { nick?: unknown; unionId?: unknown; avatarUrl?: unknown }
  return {
    nick: String(me['nick'] ?? ''),
    unionId: String(me['unionId'] ?? ''),
    avatarUrl: String(me['avatarUrl'] ?? ''),
  }
}

/** 逐字相等且恒时比较（长度不匹配直接 false，长度本身不敏感）。 */
const safeEqual = (a: string, b: string): boolean => {
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}

/**
 * 构建管理台 Fastify 实例（便于测试注入依赖）。
 * 功能域约定：路由按域隔离（/api/e2e/* 现役，未来 /api/trace/* 等平级扩展）。
 * @param config 已加载配置
 * @param deps 测试注入（store / log）
 */
export const buildServer = (config: HubConfig, deps: ConsoleDeps = {}): FastifyInstance => {
  const log = deps.log || createLog()
  const store =
    deps.store ||
    createHubStore(resolve(config.dataDir, 'console.db'), {
      defectUrlTemplate: config.defectUrlTemplate,
    })
  const dingtalkMe = deps.dingtalkMe || dingtalkMeDefault

  const app = Fastify({ logger: false, bodyLimit: 32 * 1024 * 1024 })
  app.register(multipart, {
    limits: { fileSize: config.maxAttachmentMb * 1024 * 1024, files: 500 },
  })
  if (config.corsOrigins.length > 0) {
    app.register(cors, { origin: config.corsOrigins })
  }

  const requireToken = async (
    req: {
      headers: Record<string, string | string[] | undefined>
    },
    reply: { code: (n: number) => { send: (b: unknown) => unknown } },
  ) => {
    if (!config.uploadToken) return // 内网开放模式：未配置 token，写入端点不鉴权
    const h = req.headers['authorization']
    if (typeof h !== 'string' || !safeEqual(h, `Bearer ${config.uploadToken}`)) {
      return reply.code(401).send({ error: 'invalid token' })
    }
  }

  app.get('/healthz', async () => ({ status: 'ok' }))

  // ── e2e 域：读侧门禁 ───────────────────────────────────────
  // publicRead=false（默认）：数据读端点一律要 token（纯内网模式）
  // publicRead=true：匿名放行，但只见 visibility=public；带 token 全量
  // readAll（E2E_PUBLIC_READ=all）：匿名放行且全量可见，不做 visibility 过滤（内网可信环境）
  const readTokenOk = (req: { headers: Record<string, string | string[] | undefined> }): boolean =>
    !!config.uploadToken &&
    typeof req.headers['authorization'] === 'string' &&
    safeEqual(req.headers['authorization'], `Bearer ${config.uploadToken}`)

  /** 匿名全量读或携带合法 token：两种情况都按「全量可见」处理（readAll 模式下匿名等同 token） */
  const isReader = (req: { headers: Record<string, string | string[] | undefined> }): boolean =>
    config.readAll || readTokenOk(req)

  const requireReadAuth = async (
    req: { headers: Record<string, string | string[] | undefined> },
    reply: { code: (n: number) => { send: (b: unknown) => unknown } },
  ) => {
    if (config.publicRead || config.readAll || readTokenOk(req)) return
    return reply.code(401).send({
      error:
        '读接口未开放：设 E2E_PUBLIC_READ=true 开放匿名（仅 public 数据），或携带 Bearer token',
    })
  }

  // ── e2e 域：公开读 API（趋势 / 详情 / case 跨 run 聚合 / 统计 / 附件） ──
  app.get<{ Querystring: { limit?: string; origin?: string } }>(
    '/api/e2e/runs',
    { preHandler: requireReadAuth },
    async (req) => {
      const authed = isReader(req)
      const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200)
      return {
        runs: store.listRuns({
          limit,
          origin: req.query.origin || undefined,
          visibility: authed ? undefined : 'public',
        }),
      }
    },
  )

  app.get<{ Params: { runId: string } }>(
    '/api/e2e/runs/:runId',
    { preHandler: requireReadAuth },
    async (req, reply) => {
      const authed = isReader(req)
      const run = store.getRun(req.params.runId)
      if (!run || (!authed && run.visibility !== 'public')) {
        return reply.code(404).send({ error: 'run 不存在或不可见' })
      }
      // defect 缺 url 但有 tbTaskId 时按模板兜底合成（与列表读取同规则）
      const report = JSON.parse(run.report) as {
        results?: Array<{
          caseId?: string
          failure?: { defect?: { url?: string; tbTaskId?: string; shortId?: string } }
          testcaseUrl?: string
        }>
      }
      for (const r of report.results ?? []) {
        const d = r.failure?.defect
        if (d && !d.url) d.url = composeDefectUrl(config.defectUrlTemplate, d) || undefined
        // 用例深链（打开 TB 内该用例 Modal）按本 run 的计划上下文注入
        r.testcaseUrl =
          buildTbCaseUrl(run.testplanProjectId, run.testplanId, r.caseId ?? '') || undefined
      }
      return { run: { ...run, report }, attachments: store.listAttachments(run.runId) }
    },
  )

  app.get<{ Params: { caseId: string } }>(
    '/api/e2e/cases/:caseId',
    { preHandler: requireReadAuth },
    async (req, reply) => {
      const authed = isReader(req)
      const runs = store
        .listCaseRuns(req.params.caseId)
        .filter((r) => authed || r.visibility === 'public')
      if (!runs.length) return reply.code(404).send({ error: 'case 不存在或不可见' })
      return { caseId: req.params.caseId, runs }
    },
  )

  app.get('/api/e2e/stats', { preHandler: requireReadAuth }, async (req) => {
    const visibility = isReader(req) ? undefined : 'public'
    return {
      recentRuns: store.listRuns({ limit: 20, visibility }),
      flakyCases: store.flakyCases(visibility),
      failureCategories: store.failureCategories(visibility),
    }
  })

  // 用例聚合列表（用例为主视图的主数据源：每 case 附最近执行的 run 上下文）
  app.get('/api/e2e/cases', { preHandler: requireReadAuth }, async (req) => {
    const visibility = isReader(req) ? undefined : 'public'
    return { cases: store.listCases(visibility) }
  })

  app.get<{ Params: { runId: string; '*': string } }>(
    '/files/:runId/*',
    { preHandler: requireReadAuth },
    async (req, reply) => {
      const { runId, '*': rel } = req.params
      const authed = isReader(req)
      const run = store.getRun(runId)
      if (!RUN_ID_RE.test(runId) || !rel || !run || (!authed && run.visibility !== 'public')) {
        return reply.code(404).send({ error: '文件不存在或不可见' })
      }
      const root = resolve(attachmentDir(config.dataDir, runId))
      const target = resolve(root, rel)
      if (!target.startsWith(root + sep)) return reply.code(400).send({ error: '路径非法' })
      const meta = store.getAttachmentMeta(runId, rel)
      if (!meta || !existsSync(target)) return reply.code(404).send({ error: '文件不存在' })
      // 旧数据可能落库 octet-stream：按扩展名兜底出可预览的 content-type，
      // 可内联类型一律 Content-Disposition: inline（避免浏览器点击即下载）
      const ext = rel.split('.').pop()?.toLowerCase() ?? ''
      const type =
        !meta.contentType || meta.contentType === 'application/octet-stream'
          ? (EXT_CONTENT_TYPES[ext] ?? 'application/octet-stream')
          : meta.contentType
      reply.header('content-type', type)
      const inlineable =
        type.startsWith('image/') ||
        type.startsWith('video/') ||
        type.startsWith('text/') ||
        type === 'application/json' ||
        type === 'application/pdf'
      reply.header(
        'content-disposition',
        `${inlineable ? 'inline' : 'attachment'}; filename="${basename(rel)}"`,
      )
      return reply.send(createReadStream(target))
    },
  )

  // ── e2e 域：本地上报证据链 ─────────────────────────────────
  app.post<{ Querystring: { visibility?: string } }>(
    '/api/e2e/runs',
    { preHandler: requireToken },
    async (req, reply) => {
      const vis = parseVisibility(req.query.visibility)
      if (vis === 'invalid')
        return reply.code(400).send({ error: 'visibility 只能是 internal | public' })
      const check = validateE2eReport(req.body)
      if (!check.ok) {
        return reply.code(400).send({ error: 'report.json 不满足 schema v1', errors: check.errors })
      }
      // 上报人身份（可选增强）：带 x-e2e-uploader-token（钉钉用户 accessToken）则强校验入库，
      // 无效 403 拒绝（防伪造 nick）；不带则匿名上报
      const uploaderToken = req.headers['x-e2e-uploader-token']
      let uploader: DingtalkMe | null = null
      if (typeof uploaderToken === 'string' && uploaderToken) {
        uploader = await dingtalkMe(uploaderToken)
        if (!uploader) {
          return reply.code(403).send({ error: '上报人钉钉 token 无效（x-e2e-uploader-token）' })
        }
      }
      const r = store.upsertRun(check.doc, vis, uploader)
      log.info('e2e run upserted', { runId: r.runId, created: r.created, results: r.results })
      return r
    },
  )

  // ── e2e 域：整包登记（Jenkins 打包后推送，或 agent 在 e2e 开跑时推送）──
  app.post('/api/e2e/packages', { preHandler: requireToken }, async (req, reply) => {
    const check = validatePackageRecord(req.body)
    if (!check.ok)
      return reply.code(400).send({ error: '整包记录不满足要求', errors: check.errors })
    const r = store.upsertPackage(check.doc)
    log.info('package upserted', { name: r.name, version: r.version, created: r.created })
    return r
  })

  app.get<{ Querystring: { limit?: string } }>(
    '/api/e2e/packages',
    { preHandler: requireReadAuth },
    async (req) => {
      const parsed = Number(req.query.limit)
      return {
        packages: store.listPackages(
          Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 100) : 20,
        ),
      }
    },
  )

  app.post<{ Params: { runId: string } }>(
    '/api/e2e/runs/:runId/attachments',
    { preHandler: requireToken },
    async (req, reply) => {
      const runId = req.params.runId
      if (!RUN_ID_RE.test(runId)) return reply.code(400).send({ error: 'runId 非法' })
      if (!req.isMultipart()) return reply.code(400).send({ error: '必须是 multipart/form-data' })
      const root = resolve(attachmentDir(config.dataDir, runId))
      const stored: Array<{ path: string; size: number }> = []
      for await (const part of req.parts()) {
        if (part.type !== 'file') continue
        // 协议：file part 的 name（fieldname）= attachments/ 下相对路径；
        // filename 会被 busboy basename 化且仅是来源本地名，不用它定位
        const name = part.fieldname || ''
        const target = resolve(root, name)
        if (!name || !target.startsWith(root + sep)) {
          return reply
            .code(400)
            .send({ error: `附件名非法：${name}（需为 attachments/ 下相对路径）` })
        }
        mkdirSync(dirname(target), { recursive: true })
        await pipeline(part.file, createWriteStream(target))
        const size = statSync(target).size
        store.recordAttachment(runId, name, size, part.mimetype)
        stored.push({ path: name, size })
      }
      if (!stored.length) {
        return reply
          .code(400)
          .send({ error: '未收到任何文件 part（filename = attachments/ 下相对路径）' })
      }
      log.info('e2e attachments stored', { runId, count: stored.length })
      return { runId, stored }
    },
  )

  return app
}

const start = async (): Promise<void> => {
  const config = loadHubConfig()
  if (!config.uploadToken) {
    createLog().warn(
      'E2E_UPLOAD_TOKEN 未配置：写入端点开放（内网可信模式）；配置后写入需 Bearer token',
    )
  }
  const app = buildServer(config)
  await app.listen({ port: config.port, host: '0.0.0.0' })
  createLog().info('console listening', { port: config.port, dataDir: config.dataDir })
}

if (isMain(import.meta.url)) start()
