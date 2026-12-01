interface MergePayload {
  object_kind?: string
  object_attributes?: { action?: string; state?: string }
}

/**
 * 判断 GitLab webhook payload 是否为「MR 已合并」事件。
 * 命中条件：object_kind=merge_request 且 action=merge 且 state=merged。
 */
export const isMergeEvent = (payload: unknown): boolean => {
  if (!payload || typeof payload !== 'object') return false
  const p = payload as MergePayload
  const a = p.object_attributes
  return p.object_kind === 'merge_request' && a?.action === 'merge' && a?.state === 'merged'
}
