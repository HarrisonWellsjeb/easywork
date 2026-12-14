import Fastify, { type FastifyInstance } from 'fastify'
import { realpathSync } from 'node:fs'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { loadConfig, type WebhookConfig } from './config'
import { verifyToken } from './webhook/verifyToken'
import { isMergeEvent } from './webhook/isMergeEvent'
import { parseTbIds } from './webhook/parseTbIds'
import { handleMerge, handleMrOpened } from './webhook/handleMerge'
import { startPollLoop } from './poller/pollLoop'
import { pollMrStatus } from './poller/pollMrStatus'
import { listAllOpenMrs } from './poller/listAllOpenMrs'
import { createNotifyState } from './poller/notifyState'
import { createUserEmailCache } from './service/userCache'
import { createProcessedStore, type ProcessedStore } from './util/processedStore'
import { createMailer } from './service/mailer'
import { createLog, type Logger } from './util/log'
import { type TeambitionApi } from './webhook/handleMerge'
import * as teambition from '@easywork/teambition'
import {
  getMergeRequestDetail,
  getMergeRequestDiscussions,
  getUser,
  getGitlabConfig,
} from '@easywork/gitlab'

interface GitlabMergePayload {
  object_kind?: string
  project?: { id?: string | number; web_url?: string }
  object_attributes?: {
    iid?: number | string
    title?: string
    action?: string
    state?: string
    merge_commit_sha?: string
    url?: string
    last_commit?: { title?: string }
  }
}

export interface ServerDeps {
  /** 测试注入 teambition 接口；缺省用 @easywork/teambition 真实实现 */
  teambition?: TeambitionApi
  store?: ProcessedStore
  log?: Logger
}

/**
 * 构建 Fastify 实例（便于测试注入依赖）。
 * @param config 已加载的 webhook 配置
 * @param deps 测试用注入（teambition / store / log）
 */
export const buildServer = (config: WebhookConfig, deps: ServerDeps = {}): FastifyInstance => {
  const log = deps.log || createLog()
  const store = deps.store || createProcessedStore(config.processedFile)
  const tb = deps.teambition || (teambition as TeambitionApi)
  const app = Fastify({ logger: false })

  app.get('/healthz', async () => ({ status: 'ok' }))

  app.post('/webhook', async (req, reply) => {
    const tokenHeader = req.headers['x-gitlab-token']
    const received = Array.isArray(tokenHeader) ? tokenHeader[0] : tokenHeader
    const payload = req.body as Record<string, unknown> | undefined
    const eventKind =
      (req.headers['x-gitlab-event'] as string) || payload?.['object_kind'] || 'unknown'
    const action = (payload?.['object_attributes'] as { action?: string } | undefined)?.action
    const mergeStatus = (payload?.['object_attributes'] as { merge_status?: string } | undefined)
      ?.merge_status
    const state = (payload?.['object_attributes'] as { state?: string } | undefined)?.state
    log.info('webhook received', { eventKind, action, state, mergeStatus })

    if (
      !verifyToken(received, config.gitlab?.webhookSecret, { requireToken: config.requireToken })
    ) {
      log.warn('webhook token invalid', { eventKind })
      return reply.code(401).send({ error: 'invalid token' })
    }

    const mrPayload = payload as GitlabMergePayload
    const a = mrPayload.object_attributes

    // MR 提交/重开：关联任务流转到「阻塞」
    const isMrOpened =
      mrPayload.object_kind === 'merge_request' &&
      (action === 'open' || action === 'reopen') &&
      state === 'opened'
    if (isMrOpened) {
      const mrTitle = a?.title || ''
      const tbIds = parseTbIds(mrTitle)
      const mrUrl = a?.url || `${mrPayload.project?.web_url || ''}/-/merge_requests/${a?.iid ?? ''}`
      const mrIid = a?.iid ?? ''
      const mrLink = mrUrl ? `[MR!${mrIid}](${mrUrl})` : ''
      const note = mrIid ? `[MR!${mrIid}]已提交，任务自动流转到阻塞` : config.tfsUpdateNote

      const result = await handleMrOpened(tbIds, {
        teambition: tb,
        statusNames: config.statusNames,
        statusNamesByProject: config.statusNamesByProject,
        tfsUpdateNote: note,
        mrLink,
        log,
      })
      log.info('MR 提交处理完成', {
        mrKey: `${mrPayload.project?.id}:${mrIid}`,
        success: result.success,
        skipped: result.skipped,
        failed: result.failed.length,
      })
      return { processed: true, event: 'mr-opened', ...result }
    }

    if (isMergeEvent(mrPayload)) {
      const key = `${mrPayload.project?.id}:${a?.iid}:${a?.merge_commit_sha}`
      if (store.has(key)) {
        return { skipped: 'already processed' }
      }

      const lastCommitTitle = a?.last_commit?.title || ''
      const mrTitle = a?.title || ''
      const tbIds = parseTbIds(`${lastCommitTitle} ${mrTitle}`)

      const mrUrl = a?.url || `${mrPayload.project?.web_url || ''}/-/merge_requests/${a?.iid ?? ''}`
      const mrIid = a?.iid ?? ''
      const mrLink = mrUrl ? `[MR!${mrIid}](${mrUrl})` : ''

      const note = mrIid ? `[MR!${mrIid}]已合并，任务自动流转` : config.tfsUpdateNote
      const result = await handleMerge(tbIds, {
        teambition: tb,
        statusNames: config.statusNames,
        statusNamesByProject: config.statusNamesByProject,
        tfsUpdateNote: note,
        mrLink,
        log,
      })
      store.mark(key, { tbIds, result })

      log.info('处理完成', {
        key,
        success: result.success,
        skipped: result.skipped,
        failed: result.failed.length,
      })
      return { processed: true, ...result }
    }

    return { skipped: 'not a merge event' }
  })

  app.setNotFoundHandler(async (req) => {
    log.warn('webhook 404', { url: req.url, method: req.method })
    return { error: 'not found' }
  })

  return app
}

const start = async (): Promise<void> => {
  const config = loadConfig()
  const app = buildServer(config)
  const log = createLog()
  try {
    await app.listen({ port: config.port, host: '0.0.0.0' })
    console.log(`gitlab-webhook listening on :${config.port}`)
  } catch (e) {
    console.error(e)
    process.exit(1)
  }
  if (config.email && config.pollerEnabled) {
    const mailer = createMailer(config.email!)
    const notifyState = createNotifyState(
      fileURLToPath(new URL('../data/notify-state.json', import.meta.url)),
    )
    const userCache = createUserEmailCache({ fetcher: getUser })
    startPollLoop({
      state: notifyState,
      listOpenMergeRequests: () => listAllOpenMrs({ getGitlabConfig }),
      pollOne: (input) =>
        pollMrStatus(input, {
          mailer,
          state: notifyState,
          userCache,
          log,
          getMergeRequestDetail,
          getMergeRequestDiscussions,
        }),
      intervalMs: config.pollerIntervalMs,
      log,
    })
    log.info('poller started', { intervalMs: config.pollerIntervalMs })
  }
}

const isMain = (): boolean => {
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
  } catch {
    return false
  }
}
if (isMain()) start()
