#!/usr/bin/env node
/**
 * 修改任务流转状态（CLI 调试入口 + 核心函数）。
 * 用法: node updateTaskTfs.js --status <状态名> --tb-id <短编号>
 */
import { getTaskDetail, updateTaskTfsByName, listTaskTfs } from '@easywork/teambition'
import { resolveTaskId } from '../utils/taskId'

/** updateTaskTfs 工具 options。 */
export interface UpdateTaskStatusOptions {
  status?: string
  tbId?: string
  taskId?: string
  note?: string
  list?: boolean
}

/**
 * 修改任务流转状态核心函数。
 * @param options.status 可选，目标状态名（list 模式下不需要）
 * @param options.tbId 可选，任务短编号（如 LTNQ-19995）
 * @param options.taskId 可选，任务长 id（优先于 tbId）
 * @param options.note 可选，流转备注
 * @param options.list 可选，为 true 时仅查询可用流程节点（只读），返回 { list: true, nodes }
 * @returns list 模式返回 { list: true, nodes }；否则返回状态变更结果对象
 */
export async function updateTaskStatus(options: UpdateTaskStatusOptions): Promise<unknown> {
  const { status, tbId, taskId: taskIdArg, note, list } = options

  const taskId = await resolveTaskId(taskIdArg, tbId, getTaskDetail)

  if (list) {
    const nodes = await listTaskTfs(taskId)
    console.error('可用流程节点（按工作流顺序）:')
    for (const n of nodes) {
      console.error(`  [${(n.kind || '').padEnd(6)}] ${n.name}  →  ${n.id}`)
    }
    return { list: true, nodes }
  }

  if (!status) throw new Error('缺少必填参数：--status')
  return updateTaskTfsByName(taskId, status, note)
}
