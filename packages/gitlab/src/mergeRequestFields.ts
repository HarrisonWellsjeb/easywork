import type { MergeMember, MergeRequestInfo } from './types'

/**
 * 从 GitLab MR 响应中提取成员（id/name/username），无法识别时返回 null。
 * @param raw 响应中的单个成员对象
 */
export function pickMrMember(raw: unknown): MergeMember | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== 'number') return null
  return {
    id: r.id,
    name: typeof r.name === 'string' ? r.name : '',
    username: typeof r.username === 'string' ? r.username : '',
  }
}

/**
 * 从 GitLab MR 响应中提取成员列表；字段缺失（非数组）时返回 undefined，调用方据此省略该字段。
 * @param raw 响应中的成员数组字段
 */
export function pickMrMembers(raw: unknown): MergeMember[] | undefined {
  if (!Array.isArray(raw)) return undefined
  return raw.map(pickMrMember).filter((m): m is MergeMember => m !== null)
}

/**
 * 从 GitLab MR 响应中提取可选字段（description/web_url/assignee/assignees/reviewers/squash/remove_source_branch/labels），
 * 仅包含响应中实际存在或可归一化的字段，供查询（getMergeRequest）与更新（updateMergeRequest）共用。
 * @param data GitLab MR API 响应对象
 */
export function pickOptionalMrFields(data: Record<string, unknown>): Partial<MergeRequestInfo> {
  const assignee = data.assignee === null ? null : pickMrMember(data.assignee)
  const assignees = pickMrMembers(data.assignees)
  const reviewers = pickMrMembers(data.reviewers)
  const remove_source_branch =
    typeof data.force_remove_source_branch === 'boolean'
      ? data.force_remove_source_branch
      : typeof data.should_remove_source_branch === 'boolean'
        ? data.should_remove_source_branch
        : typeof data.remove_source_branch === 'boolean'
          ? data.remove_source_branch
          : undefined
  const labels = Array.isArray(data.labels)
    ? data.labels.filter((l): l is string => typeof l === 'string')
    : undefined
  return {
    ...(typeof data.description === 'string' ? { description: data.description } : {}),
    ...(typeof data.web_url === 'string' ? { web_url: data.web_url } : {}),
    ...(data.assignee !== undefined ? { assignee } : {}),
    ...(assignees !== undefined ? { assignees } : {}),
    ...(reviewers !== undefined ? { reviewers } : {}),
    ...(typeof data.squash === 'boolean' ? { squash: data.squash } : {}),
    ...(remove_source_branch !== undefined ? { remove_source_branch } : {}),
    ...(labels !== undefined ? { labels } : {}),
  }
}
