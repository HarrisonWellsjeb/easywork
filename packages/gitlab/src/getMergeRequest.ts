import { getGitLabConfig } from './config'
import { pickOptionalMrFields } from './mergeRequestFields'
import type { MergeRequestInfo } from './types'

/**
 * 查询指定项目某个 Merge Request 的关键信息。
 * @param projectId GitLab 项目 ID
 * @param mrIid MR 内部编号
 * @returns { state, title, target_branch, source_branch, description?, web_url?, assignee?, assignees?, reviewers? }
 */
export const getMergeRequest = async (
  projectId: string,
  mrIid: string | number,
): Promise<MergeRequestInfo> => {
  const { API_BASE, TOKEN } = await getGitLabConfig()
  const res = await fetch(`${API_BASE}/projects/${projectId}/merge_requests/${mrIid}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${TOKEN}` },
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`查询 MR 信息失败：${res.status} ${res.statusText} - ${text}`)
  }

  const data = (await res.json()) as Record<string, unknown>
  return {
    state: String(data.state ?? ''),
    title: String(data.title ?? ''),
    target_branch: String(data.target_branch ?? ''),
    source_branch: String(data.source_branch ?? ''),
    ...pickOptionalMrFields(data),
  }
}
