import { request } from './request'

export interface SearchSprintOptions {
  /** 迭代 ID 集合,逗号组合 */
  sprintIds?: string
  /** 迭代名字模糊查 */
  q?: string
  /** 每页长度 */
  pageSize?: number
  /** 分页标 */
  pageToken?: string
}

/**
 * 搜索项目下的迭代(sprint)。
 * 用 sprintIds 批量查时,传 { sprintIds: 'id1,id2' }。
 * @param projectId 项目 ID
 * @param opts 查询参数(sprintIds / q / pageSize / pageToken)
 * @returns Teambition 原始响应,结构 { result: [{ id, name, projectId, status, ... }] }
 */
export const searchSprint = async (
  projectId: string,
  opts?: SearchSprintOptions,
  operatorId?: string,
): Promise<unknown> => {
  if (!projectId) {
    throw new Error('projectId 不能为空')
  }

  const params = new URLSearchParams()
  if (opts?.sprintIds) params.set('sprintIds', opts.sprintIds)
  if (opts?.q) params.set('q', opts.q)
  if (opts?.pageSize) params.set('pageSize', String(opts.pageSize))
  if (opts?.pageToken) params.set('pageToken', opts.pageToken)
  const qs = params.toString()
  const path = qs
    ? `/v3/project/${projectId}/sprint/search?${qs}`
    : `/v3/project/${projectId}/sprint/search`

  return request(path, { operatorId })
}
