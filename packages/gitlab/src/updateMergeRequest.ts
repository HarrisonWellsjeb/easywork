import { getGitLabConfig } from './config'
import { pickOptionalMrFields } from './mergeRequestFields'
import type { MergeRequestInfo } from './types'

/** MR 状态变更事件。 */
export type MergeRequestStateEvent = 'close' | 'reopen'

/** 更新 MR 请求载荷（对应 GitLab PUT /projects/:id/merge_requests/:merge_request_iid）。 */
export interface UpdateMergeRequestPayload {
  title?: string
  description?: string
  assignee_id?: number
  assignee_ids?: number[]
  reviewer_ids?: number[]
  target_branch?: string
  squash?: boolean
  remove_source_branch?: boolean
  labels?: string
  state_event?: MergeRequestStateEvent
}

/** 更新 MR 返回结果。 */
export interface UpdatedMergeRequest extends MergeRequestInfo {
  iid: number
  project_id?: number
}

/** 可选依赖注入（单测用）。 */
export interface UpdateMergeRequestDeps {
  getGitLabConfig?: typeof getGitLabConfig
  fetcher?: typeof fetch
}

function encodeProject(projectId: string | number): string {
  const raw = String(projectId).trim()
  if (!raw) throw new Error('projectId 不能为空')
  return raw.includes('/') ? encodeURIComponent(raw) : raw
}

/**
 * 更新指定项目的 Merge Request（PUT /api/v4/projects/:id/merge_requests/:merge_request_iid）。
 * 仅提交显式传入的字段，未传字段保持原值不变。
 * @param projectId GitLab 项目 ID 或项目路径
 * @param mrIid MR 项目内编号（正整数）
 * @param payload 待更新字段（至少一项）
 * @param deps 可选依赖注入（测试用）
 */
export const updateMergeRequest = async (
  projectId: string | number,
  mrIid: string | number,
  payload: UpdateMergeRequestPayload,
  deps: UpdateMergeRequestDeps = {},
): Promise<UpdatedMergeRequest> => {
  const encodedProject = encodeProject(projectId)
  const iid = Number(mrIid)
  if (!Number.isInteger(iid) || iid <= 0) {
    throw new Error(`mrIid 必须是正整数：${mrIid}`)
  }

  const body: Record<string, unknown> = {}
  if (payload.title !== undefined) body.title = payload.title
  if (payload.description !== undefined) body.description = payload.description
  if (payload.assignee_id !== undefined) body.assignee_id = payload.assignee_id
  if (payload.assignee_ids !== undefined) body.assignee_ids = payload.assignee_ids
  if (payload.reviewer_ids !== undefined) body.reviewer_ids = payload.reviewer_ids
  if (payload.target_branch !== undefined) body.target_branch = payload.target_branch
  if (payload.squash !== undefined) body.squash = payload.squash
  if (payload.remove_source_branch !== undefined) {
    body.remove_source_branch = payload.remove_source_branch
  }
  if (payload.labels !== undefined) body.labels = payload.labels
  if (payload.state_event !== undefined) body.state_event = payload.state_event

  if (Object.keys(body).length === 0) {
    throw new Error('至少需要提供一个待更新字段')
  }

  const loadConfig = deps.getGitLabConfig ?? getGitLabConfig
  const fetcher = deps.fetcher ?? fetch
  const { API_BASE, TOKEN } = await loadConfig()

  const res = await fetcher(`${API_BASE}/projects/${encodedProject}/merge_requests/${iid}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`更新 MR 失败：${res.status} ${res.statusText} - ${text}`)
  }

  const data = (await res.json()) as Record<string, unknown>
  return {
    iid: typeof data.iid === 'number' ? data.iid : iid,
    ...(typeof data.project_id === 'number' ? { project_id: data.project_id } : {}),
    state: String(data.state ?? ''),
    title: String(data.title ?? ''),
    target_branch: String(data.target_branch ?? ''),
    source_branch: String(data.source_branch ?? ''),
    ...pickOptionalMrFields(data),
  }
}
