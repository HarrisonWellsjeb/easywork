import { request } from './request'
import type { TeambitionTaskTfsListItem, TeambitionTaskTfsNode } from './types'

/**
 * 获取任务所在工作流列表（tfs，原始返回）。
 * 返回该任务所属任务流的全部流程节点（含已删除节点与完整字段）。
 * 若仅需「可用流程节点」列表用于修改任务状态，优先用 listTaskTfs。
 * @param taskId 任务 ID
 */
export const getTaskTfs = async (
  taskId: string,
  operatorId?: string,
): Promise<{ result?: TeambitionTaskTfsNode[] }> => {
  if (!taskId) {
    throw new Error('taskId 不能为空')
  }

  return request(`/v3/task/${taskId}/tfs`, { operatorId })
}

/**
 * 列出任务可用的流程节点（任务流转状态）。
 * 基于 getTaskTfs 过滤掉已删除节点，并按工作流顺序（pos 升序）排序，
 * 返回精简列表，供 updateTaskTfs 修改任务状态时选用：
 *   - id   → 作为 updateTaskTfs 的 taskflowstatusId
 *   - name → 作为 updateTaskTfs 的 tfsName
 * kind 为节点类型：start（开始）/ unset（中间）/ end（结束）。
 * @param taskId 任务 ID
 */
export const listTaskTfs = async (
  taskId: string,
  operatorId?: string,
): Promise<TeambitionTaskTfsListItem[]> => {
  const data = await getTaskTfs(taskId, operatorId)
  const nodes = Array.isArray(data?.result) ? data.result : []

  return nodes
    .filter((n) => !n.isDeleted)
    .map((n) => ({ id: n.id, name: n.name, kind: n.kind, pos: n.pos }))
    .sort((a, b) => a.pos - b.pos)
}
