import type { Logger } from '../util/log'
import type { MergeResult } from '../webhook/handleMerge'
import { listMergedMrs, type ListMergedMrsDeps, type MergedMrRef } from './listMergedMrs'
import { findMissedMergeMrs, type MissedMr } from './findMissedMrs'

export interface ReconcileDeps {
  /** 列出 since 之后合并的 MR（生产用 listMergedMrs） */
  listMerged: (since: string) => Promise<MergedMrRef[]>
  /** 判断幂等键是否已处理 */
  hasProcessed: (key: string) => boolean
  /** 标记已处理（写 processed store） */
  markProcessed: (key: string, data: unknown) => void
  /** 处理单个漏掉 MR 的合并事件（与 webhook 路径同一份 handleMerge 逻辑） */
  processMerge: (mr: MissedMr) => Promise<MergeResult>
  log?: Logger
}

export interface ReconcileResult {
  /** 查询到的已合并 MR 数 */
  merged: number
  /** 判定为漏单的 MR 数 */
  missed: number
  /** 补偿成功条数（success + skipped：已在目标状态也算补过） */
  processed: number
  /** 失败数 */
  failed: number
  /** 失败明细 */
  failures: Array<{ key: string; error: string }>
}

/** 默认只回看近期窗口（24h），避免首次上线把历史 MR 全量重放。 */
export const DEFAULT_RECONCILE_WINDOW_MS = 24 * 60 * 60 * 1000

/**
 * 启动时漏单补偿：扫描 windowMs 内已合并但未处理的 MR，重放合并事件。
 * - 只处理标题可解析出 TB 短编号的 MR
 * - 每条成功后写入 processed store，避免重复流转
 * - 任何异常不抛出（补偿失败不阻塞服务启动）
 * @param deps 查询/幂等/处理注入
 * @param opts 回看窗口（毫秒）
 */
export const reconcileMissedMerges = async (
  deps: ReconcileDeps,
  opts: { windowMs?: number } = {},
): Promise<ReconcileResult> => {
  const { log } = deps
  const windowMs = opts.windowMs ?? DEFAULT_RECONCILE_WINDOW_MS
  const since = new Date(Date.now() - windowMs).toISOString()

  const merged = await deps.listMerged(since)
  const missed = findMissedMergeMrs(merged, deps.hasProcessed)

  log?.info?.('reconcile: begin', { since, merged: merged.length, missed: missed.length })

  let processed = 0
  let failed = 0
  const failures: Array<{ key: string; error: string }> = []

  for (const mr of missed) {
    try {
      const result = await deps.processMerge(mr)
      deps.markProcessed(mr.key, { tbIds: mr.tbIds, result, source: 'reconcile' })
      processed++
      log?.info?.('reconcile: processed', {
        key: mr.key,
        tbIds: mr.tbIds,
        success: result.success,
        skipped: result.skipped,
        pending: result.pending,
        failed: result.failed.length,
      })
    } catch (err) {
      failed++
      const error = err instanceof Error ? err.message : String(err)
      failures.push({ key: mr.key, error })
      log?.warn?.('reconcile: failed', { key: mr.key, error })
    }
  }

  log?.info?.('reconcile: done', { missed: missed.length, processed, failed })
  return { merged: merged.length, missed: missed.length, processed, failed, failures }
}

/** 构造生产环境 listMerged 适配器（转调 listMergedMrs）。 */
export const createListMerged =
  (deps: ListMergedMrsDeps): ((since: string) => Promise<MergedMrRef[]>) =>
  (since) =>
    listMergedMrs(since, deps)
