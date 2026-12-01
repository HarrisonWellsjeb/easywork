import { getGitlabConfig } from './config'

export interface MergeRequestDetail {
  iid: number
  title: string
  state: string
  merge_status: string
  sha: string
  blocking_discussions_resolved: boolean
  has_conflicts: boolean
  web_url: string
  source_branch: string
  target_branch: string
  author: { id: number; name: string; username: string }
  assignees: Array<{ id: number; name: string; username: string }>
}

/**
 * 查 MR 完整详情（含 assignees、author、议题状态、冲突状态）。
 * @param projectId GitLab 项目 ID
 * @param mrIid MR 内部编号
 */
export const getMergeRequestDetail = async (
  projectId: string,
  mrIid: string | number,
): Promise<MergeRequestDetail> => {
  const { API_BASE, TOKEN } = await getGitlabConfig()
  const res = await fetch(`${API_BASE}/projects/${projectId}/merge_requests/${mrIid}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${TOKEN}` },
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`查询 MR 详情失败：${res.status} ${res.statusText} - ${text}`)
  }

  const d = (await res.json()) as Record<string, unknown>
  return {
    iid: d.iid as number,
    title: d.title as string,
    state: d.state as string,
    merge_status: d.merge_status as string,
    sha: (d.sha as string) ?? '',
    blocking_discussions_resolved: (d.blocking_discussions_resolved as boolean) ?? false,
    has_conflicts: (d.has_conflicts as boolean) ?? false,
    web_url: d.web_url as string,
    source_branch: d.source_branch as string,
    target_branch: d.target_branch as string,
    author: d.author as { id: number; name: string; username: string },
    assignees: (d.assignees as Array<{ id: number; name: string; username: string }>) ?? [],
  }
}
