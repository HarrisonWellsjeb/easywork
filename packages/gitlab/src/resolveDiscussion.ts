import { getGitlabConfig } from './config'
import type { Discussion } from './discussionTypes'

/**
 * resolve 或 unresolve 指定 MR discussion thread。
 * @param projectId GitLab 项目 ID（URL 编码）
 * @param mrIid MR 内部编号
 * @param discussionId discussion thread ID
 * @param resolved true=resolve，false=unresolve
 * @returns 更新后的 discussion 对象
 */
export const resolveDiscussion = async (
  projectId: string,
  mrIid: string | number,
  discussionId: string,
  resolved: boolean,
): Promise<Discussion> => {
  const { API_BASE, TOKEN } = await getGitlabConfig()
  const res = await fetch(
    `${API_BASE}/projects/${projectId}/merge_requests/${mrIid}/discussions/${discussionId}?resolved=${resolved}`,
    {
      method: 'PUT',
      headers: { Authorization: `Bearer ${TOKEN}` },
    },
  )

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`resolve discussion 失败：${res.status} ${res.statusText} - ${text}`)
  }

  return (await res.json()) as Discussion
}
