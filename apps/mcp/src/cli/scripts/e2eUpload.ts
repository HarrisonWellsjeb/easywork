/**
 * e2eUpload — run 证据链上报核心（CLI 子命令 easywork-e2e-report upload 与 MCP 域工具
 * e2e_upload_report 共用，无子进程）。
 *
 * 把 <runDir> 整体上报到 easywork 管理台（apps/console）：
 *   1. POST /api/e2e/runs        — report.json 原文（服务端按 REPORT_SCHEMA v1 核心契约校验）
 *   2. POST /api/e2e/runs/:id/attachments — attachments/ 下逐文件，multipart file part 的
 *      name = "attachments/<相对路径>"（服务端按 name 落盘；filename 会被 basename 化，不用）
 *
 * 重复上报按 runId 覆盖修正（幂等 upsert）；单附件失败即中止并带文件名报错。
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

/** 管理台端口：与 broker 同主机部署，端口钉死（broker 自身端口也是钉死的约定） */
export const CONSOLE_PORT = 3100

/**
 * 由 broker 地址推导管理台上报地址：复用 broker 配置的主机，端口替换为钉死的 3100（丢弃 broker 路径前缀）。
 * @param brokerUrl broker 地址（resolveBrokerUrl() 的结果，带或不带端口/路径）
 */
export function resolveConsoleUrl(brokerUrl: string): string {
  const u = new URL(brokerUrl)
  u.port = String(CONSOLE_PORT)
  return u.origin
}

export interface UploadOptions {
  /** 管理台地址（部署 apps/console 的服务，如 http://10.x.x.x:3100） */
  baseUrl: string
  /** 上报 token（管理台配置了 E2E_UPLOAD_TOKEN 时必传；内网开放模式省略） */
  token?: string
  /** 公开性：public = 该 run 对公网追踪展示开放；缺省 internal */
  visibility?: 'internal' | 'public'
  /** 上报人钉钉 accessToken（登录态 dingtalk 段）：管理台调钉钉 /contact/users/me 校验后记为 uploader；缺省匿名 */
  uploaderToken?: string
}

export interface UploadResult {
  runId: string
  created: boolean
  results: number
  stored: Array<{ path: string; size: number }>
}

/** 递归列出目录下全部文件的相对路径（posix 分隔）。 */
const walkFiles = (dir: string, prefix = ''): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walkFiles(join(dir, e.name), `${prefix}${e.name}/`) : [`${prefix}${e.name}`],
  )

/** 单文件 multipart body（file part 的 name = 附件相对路径，见协议注释）。 */
const multipartBody = (name: string, data: Buffer): { body: Buffer; contentType: string } => {
  const boundary = `----easywork-upload-${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 8)}`
  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
    ),
    data,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ])
  return { body, contentType: `multipart/form-data; boundary=${boundary}` }
}

const throwHttpError = async (label: string, res: Response): Promise<never> => {
  const text = await res.text().catch(() => '')
  throw new Error(`${label}失败（HTTP ${res.status}）${text ? `：${text}` : ''}`)
}

/**
 * 上传 run 证据链到管理台。
 * @param runDir run 目录（含 report.json，可选 attachments/）
 * @param opts 管理台地址、公开性（token 仅在管理台配置了 E2E_UPLOAD_TOKEN 时传入）
 */
export async function uploadRun(runDir: string, opts: UploadOptions): Promise<UploadResult> {
  const reportPath = join(runDir, 'report.json')
  if (!existsSync(reportPath)) throw new Error(`未找到 ${reportPath}（run 目录需含 report.json）`)
  const headers: Record<string, string> = opts.token
    ? { authorization: `Bearer ${opts.token}` }
    : {}
  const base = opts.baseUrl.replace(/\/+$/, '')

  const runRes = await fetch(
    `${base}/api/e2e/runs${opts.visibility ? `?visibility=${opts.visibility}` : ''}`,
    {
      method: 'POST',
      headers: {
        ...headers,
        'content-type': 'application/json',
        ...(opts.uploaderToken ? { 'x-e2e-uploader-token': opts.uploaderToken } : {}),
      },
      body: readFileSync(reportPath),
    },
  )
  if (!runRes.ok) await throwHttpError('report 上报', runRes)
  const ack = (await runRes.json()) as { runId: string; created: boolean; results: number }

  const stored: Array<{ path: string; size: number }> = []
  const attachmentsDir = join(runDir, 'attachments')
  if (existsSync(attachmentsDir)) {
    for (const rel of walkFiles(attachmentsDir)) {
      const buf = readFileSync(join(attachmentsDir, rel))
      const { body, contentType } = multipartBody(`attachments/${rel}`, buf)
      const fileRes = await fetch(`${base}/api/e2e/runs/${ack.runId}/attachments`, {
        method: 'POST',
        headers: { ...headers, 'content-type': contentType },
        body,
      })
      if (!fileRes.ok) await throwHttpError(`附件 attachments/${rel} 上传`, fileRes)
      stored.push({ path: `attachments/${rel}`, size: statSync(join(attachmentsDir, rel)).size })
    }
  }
  return { runId: ack.runId, created: ack.created, results: ack.results, stored }
}
