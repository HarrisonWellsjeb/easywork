import { getGitlabConfig } from './config'
import type { Discussion } from './discussionTypes'

/**
 * 获取指定 MR 的所有 discussion threads（含评论、位置、resolve 状态）。
 * @param projectId GitLab 项目 ID（URL 编码）
 * @param mrIid MR 内部编号
 * @returns discussion 列表（每个含 notes 数组）
 */
export const getMergeRequestDiscussions = async (
  projectId: string,
  mrIid: string | number,
): Promise<Discussion[]> => {
  const { API_BASE, TOKEN } = await getGitlabConfig()
  const res = await fetch(`${API_BASE}/projects/${projectId}/merge_requests/${mrIid}/discussions`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${TOKEN}` },
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`获取 MR discussions 失败：${res.status} ${res.statusText} - ${text}`)
  }

  return (await res.json()) as Discussion[]
}
