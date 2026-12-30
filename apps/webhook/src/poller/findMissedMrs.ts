import { parseTeambitionIds } from '../webhook/parseTeambitionIds'
import type { MergedMrRef } from './listMergedMrs'

export interface MissedMr extends MergedMrRef {
  /** 与 webhook 幂等键同构：`${projectId}:${mrIid}:${mergeCommitSha}` */
  key: string
  /** 从 MR 标题解析出的 Teambition 短编号 */
  tbIds: string[]
}

/** 与 webhook 幂等键同构的 key。 */
export const mergeKeyOf = (mr: {
  projectId: string
  mrIid: number
  mergeCommitSha: string
}): string => `${mr.projectId}:${mr.mrIid}:${mr.mergeCommitSha}`

/**
 * 找出「已合并但从未被处理过」的 MR：不在 processed 幂等记录里，且标题能解析出 TB 短编号。
 * 用于 webhook 漏单补偿（崩溃/停机窗口内送达失败的 merge 事件）。
 * @param mergedMrs 已合并 MR 列表
 * @param hasProcessed 判断幂等键是否已处理（store.has）
 */
export const findMissedMergeMrs = (
  mergedMrs: MergedMrRef[],
  hasProcessed: (key: string) => boolean,
): MissedMr[] => {
  const out: MissedMr[] = []
  for (const mr of mergedMrs) {
    const key = mergeKeyOf(mr)
    if (hasProcessed(key)) continue
    const tbIds = parseTeambitionIds(mr.title)
    if (tbIds.length === 0) continue
    out.push({ ...mr, key, tbIds })
  }
  return out
}
