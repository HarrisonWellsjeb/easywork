#!/usr/bin/env node
/**
 * 修改任务流转状态（CLI 调试入口 + 核心函数）。
 * 用法: node updateTaskTfs.js --status <状态名> --tb-id <短编号>
 */
import { changeTaskStatus, type ChangeTaskStatusOpts } from '../utils/updateTaskTfs'

/** updateTaskTfs 工具 options（camelCase，与 utils 层 ChangeTaskStatusOpts 一致）。 */
export type UpdateTaskStatusOptions = ChangeTaskStatusOpts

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
  const result = (await changeTaskStatus(options)) as {
    list?: boolean
    nodes?: Array<{ kind?: string; name?: string; id?: string }>
  }
  if (result.list) {
    console.error('可用流程节点（按工作流顺序）:')
    for (const n of result.nodes || []) {
      console.error(`  [${(n.kind || '').padEnd(6)}] ${n.name}  →  ${n.id}`)
    }
  }
  return result
}
