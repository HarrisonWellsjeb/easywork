import { getGitlabConfig } from './config'

export interface CreateMergeRequestPayload {
  source_branch: string
  target_branch: string
  title: string
  assignee_id?: number
  description?: string
}

/**
 * 创建指定项目的 Merge Request（squash 与 remove_source_branch 固定为 true，按约定不在调用方暴露）。
 * 合并后自动删除源分支，避免远程残留无用分支。
 * @param projectId GitLab 项目 ID
 * @param payload MR 参数
 */
export const createMergeRequest = async (
  projectId: string,
  payload: CreateMergeRequestPayload,
): Promise<unknown> => {
  const { API_BASE, TOKEN } = await getGitlabConfig()
  const res = await fetch(`${API_BASE}/projects/${projectId}/merge_requests`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...payload, squash: true, remove_source_branch: true }),
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`创建 MR 失败：${res.status} ${res.statusText} - ${text}`)
  }

  return res.json()
}
