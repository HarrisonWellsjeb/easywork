import { getGitlabConfig } from './config'
import type { DiscussionNote } from './discussionTypes'

/**
 * 在指定 MR discussion thread 下回复评论。
 * @param projectId GitLab 项目 ID（URL 编码）
 * @param mrIid MR 内部编号
 * @param discussionId discussion thread ID
 * @param body 评论内容（支持 Markdown）
 * @returns 创建的 note 对象
 */
export const createMergeRequestNote = async (
  projectId: string,
  mrIid: string | number,
  discussionId: string,
  body: string,
): Promise<DiscussionNote> => {
  const { API_BASE, TOKEN } = await getGitlabConfig()
  const res = await fetch(
    `${API_BASE}/projects/${projectId}/merge_requests/${mrIid}/discussions/${discussionId}/notes`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ body }),
    },
  )

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`回复 MR 评论失败：${res.status} ${res.statusText} - ${text}`)
  }

  return (await res.json()) as DiscussionNote
}
