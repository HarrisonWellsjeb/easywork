import { getGitlabConfig } from './config'

export interface MergeRequestCommit {
  id: string
  short_id: string
  title: string
  message: string
  author_name: string
  author_email: string
}

/**
 * 获取指定 Merge Request 的所有 commits。
 * @param projectId GitLab 项目 ID
 * @param mrIid MR 内部编号
 * @returns commit 列表（含 title、message 等）
 */
export const getMergeRequestCommits = async (
  projectId: string,
  mrIid: string | number,
): Promise<MergeRequestCommit[]> => {
  const { API_BASE, TOKEN } = await getGitlabConfig()
  const res = await fetch(`${API_BASE}/projects/${projectId}/merge_requests/${mrIid}/commits`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${TOKEN}` },
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`获取 MR commits 失败：${res.status} ${res.statusText} - ${text}`)
  }

  return (await res.json()) as MergeRequestCommit[]
}
