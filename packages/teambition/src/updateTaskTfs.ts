import { request } from './request'
import { listTaskTfs } from './getTaskTfs'

export interface UpdateTaskTfsPayload {
  /** 任务状态ID（来自 listTaskTfs 的节点 id） */
  taskflowstatusId: string
  /** 任务状态名称（来自 listTaskTfs 的节点 name） */
  tfsName?: string
  /** 任务流转说明 */
  tfsUpdateNote?: string
}

/**
 * 修改任务的任务流转状态（taskflowstatus）。
 * taskflowstatusId 与 tfsName 必须取自该任务的可用流程节点，
 * 可先用 listTaskTfs(taskId) 查询可选状态。
 * @param taskId 任务 ID
 * @param payload 状态流转参数
 */
export const updateTaskTfs = async (
  taskId: string,
  payload: UpdateTaskTfsPayload,
  operatorId?: string,
): Promise<unknown> => {
  if (!taskId) {
    throw new Error('taskId 不能为空')
  }
  if (!payload?.taskflowstatusId) {
    throw new Error('taskflowstatusId 不能为空')
  }

  return request(`/v3/task/${taskId}/taskflowstatus`, {
    method: 'PUT',
    operatorId,
    body: {
      taskflowstatusId: payload.taskflowstatusId,
      tfsName: payload.tfsName,
      tfsUpdateNote: payload.tfsUpdateNote,
    },
  })
}

/**
 * 按状态名称修改任务的任务流转状态（updateTaskTfs 的便捷封装）。
 * 内部先调用 listTaskTfs 查询可用流程节点，按名称匹配出 taskflowstatusId，
 * 名称不存在于可用节点时直接报错并列出可选项，避免误传非法状态。
 * @param taskId 任务 ID
 * @param statusName 目标状态名称（如「修复中」「已解决」，来自 listTaskTfs 的节点 name）
 * @param note 任务流转说明
 */
export const updateTaskTfsByName = async (
  taskId: string,
  statusName: string,
  note?: string,
  operatorId?: string,
): Promise<unknown> => {
  if (!taskId) {
    throw new Error('taskId 不能为空')
  }
  if (!statusName) {
    throw new Error('statusName 不能为空')
  }

  const nodes = await listTaskTfs(taskId, operatorId)
  const target = nodes.find((n) => n.name === statusName)
  if (!target) {
    throw new Error(
      `状态「${statusName}」不在可用流程节点中，可选：${nodes.map((n) => n.name).join('、')}`,
    )
  }

  return updateTaskTfs(
    taskId,
    {
      taskflowstatusId: target.id,
      tfsName: target.name,
      tfsUpdateNote: note,
    },
    operatorId,
  )
}
