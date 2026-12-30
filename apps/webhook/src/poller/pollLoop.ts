import type { NotifyState } from './notifyState'
import type { OpenMrRef } from './listAllOpenMrs'
import type { PollAction } from './pollMrStatus'
import type { Logger } from '../util/log'

export interface PollLoopDeps {
  state: NotifyState
  log?: Logger
  listOpenMergeRequests: () => Promise<OpenMrRef[]>
  pollOne: (input: { projectId: string; mrIid: number }) => Promise<PollAction>
  /** 每轮附加的漏单补偿（如无 webhook 的项目）：异常只记日志，不影响本轮其它逻辑 */
  reconcilePast?: () => Promise<void>
  intervalMs?: number
  runImmediately?: boolean
}

export interface PollLoopHandle {
  stop: () => void
}

const mrKeyOf = (m: { projectId: string; mrIid: number }): string => `${m.projectId}:${m.mrIid}`

/**
 * 启动轮询循环，返回 handle 用于停止（测试/优雅关闭）。
 * - 每 intervalMs 执行一次：列出 open MR → 并发 pollOne（allSettled 错误隔离）→ 清理消失的 mrKey
 * - listOpenMergeRequests 失败：跳过本轮，下轮重试
 * @param deps 调度依赖
 */
export const startPollLoop = (deps: PollLoopDeps): PollLoopHandle => {
  const { state, log } = deps
  const intervalMs = deps.intervalMs ?? 120000
  const runImmediately = deps.runImmediately ?? true
  let timer: NodeJS.Timeout | null = null
  let stopped = false

  const cycle = async (): Promise<void> => {
    if (stopped) return
    let openMrs: OpenMrRef[]
    try {
      openMrs = await deps.listOpenMergeRequests()
    } catch (err) {
      log?.warn?.('poll cycle list failed', {
        error: err instanceof Error ? err.message : String(err),
        skipped: true,
      })
      return
    }
    log?.info?.('poll cycle begin', { mrCount: openMrs.length })

    const currentKeys = new Set(openMrs.map(mrKeyOf))
    const settled = await Promise.allSettled(openMrs.map((mr) => deps.pollOne(mr)))
    let notified = 0
    let failed = 0
    settled.forEach((s, i) => {
      const mr = openMrs[i]
      const mrKey = mrKeyOf(mr)
      if (s.status === 'fulfilled') {
        if (s.value.action === 'notified-mergeable' || s.value.action === 'notified-unresolved')
          notified++
      } else {
        failed++
        log?.warn?.('poll mr failed', {
          mrKey,
          error: s.reason instanceof Error ? s.reason.message : String(s.reason),
        })
      }
    })

    let cleaned = 0
    for (const key of Object.keys(state.all())) {
      if (!currentKeys.has(key)) {
        state.clear(key)
        cleaned++
      }
    }

    log?.info?.('poll cycle done', { processed: openMrs.length, notified, failed, cleaned })

    if (deps.reconcilePast) {
      try {
        await deps.reconcilePast()
      } catch (err) {
        log?.warn?.('poll reconcile failed', {
          error: err instanceof Error ? err.message : String(err),
        })
      }
    }
  }

  const schedule = (): void => {
    if (stopped) return
    timer = setTimeout(async () => {
      await cycle()
      schedule()
    }, intervalMs)
  }

  if (runImmediately) {
    cycle().finally(() => schedule())
  } else {
    schedule()
  }

  return {
    stop: (): void => {
      stopped = true
      if (timer) clearTimeout(timer)
    },
  }
}
