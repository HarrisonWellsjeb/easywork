/**
 * 任务流转状态修改（纯库，无 CLI 副作用）。
 * 被 afterMrTrace 等编排器 import 调用。
 */
import { updateTaskTfsByName, listTaskTfs } from '@easywork/teambition'
import { readWorkflowJson } from './addTaskComment'

/** 解析 taskId：优先直传，否则从 workflow/<tb-id>/task.json 取。 */
async function resolveTaskId(
  taskIdArg: string | undefined,
  tbId: string | undefined,
): Promise<string> {
  if (taskIdArg) return taskIdArg
  if (!tbId) throw new Error('必须提供 --tb-id 或 --task-id 之一')
  const taskId = (readWorkflowJson(tbId, 'task.json') as { taskId?: string }).taskId
  if (!taskId) throw new Error(`${tbId}/task.json 中缺少 taskId`)
  return taskId
}

export interface ChangeTaskStatusOpts {
  status?: string
  tbId?: string
  taskId?: string
  note?: string
  list?: boolean
}

/**
 * 修改任务流转状态。失败抛错。
 * list 模式仅查询可用流程节点（只读）。
 * @param opts 状态变更参数
 */
export async function changeTaskStatus(opts: ChangeTaskStatusOpts): Promise<unknown> {
  const { status, tbId, taskId, note, list } = opts

  if (list) {
    const taskflowstatusId = await resolveTaskId(taskId, tbId)
    const nodes = await listTaskTfs(taskflowstatusId)
    return { list: true, nodes }
  }

  if (!status) throw new Error('缺少必填参数：--status')
  const taskflowstatusId = await resolveTaskId(taskId, tbId)
  return updateTaskTfsByName(taskflowstatusId, status, note)
}
