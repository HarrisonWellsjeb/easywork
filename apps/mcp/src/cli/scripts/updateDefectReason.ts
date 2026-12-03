#!/usr/bin/env node
// 回写缺陷任务的「缺陷原因和修复方案」自定义字段（富文本）。原子工具：reason 显式传参。
// 用法: node updateDefectReason.js --tb-id <短编号> --reason <markdown> [--task-id <长id>]
import {
  getTaskDetail,
  createRtfToken,
  updateTaskCustomfield,
  DEFECT_REASON_CFID,
} from '@easywork/teambition'

/** updateDefectReason options。 */
export interface UpdateDefectReasonOptions {
  /** 可选。任务短编号（如 LTNQ-19995）；与 taskId 至少提供一个 */
  tbId?: string
  /** 可选。任务长 id；与 tbId 至少提供一个 */
  taskId?: string
  /** 必填。缺陷原因和修复方案（markdown 文本，不能为空白） */
  reason: string
}

const FIELD_TITLE = '缺陷原因和修复方案'

/**
 * 回写缺陷任务的「缺陷原因和修复方案」自定义字段（富文本）。
 * @param options.tbId 可选，任务短编号
 * @param options.taskId 可选，任务长 id（优先于 tbId）
 * @param options.reason 必填，markdown 格式的缺陷原因和修复方案
 * @returns { ok: true, taskId, field }
 */
export async function updateDefectReasonTool(options: UpdateDefectReasonOptions): Promise<unknown> {
  const { tbId, taskId: taskIdArg, reason } = options

  if ((!tbId && !taskIdArg) || !reason) {
    throw new Error('缺少必填参数：--tb-id 或 --task-id 至少提供一个，且 --reason 必填')
  }
  if (!reason.trim()) {
    throw new Error('reason 不能为空')
  }

  // 1. 定位 taskId：优先直传，否则按短编号查询
  let taskId = taskIdArg
  if (!taskId) {
    const detail = (await getTaskDetail([tbId as string])) as {
      result?: Array<{ taskId?: string }>
    }
    taskId = detail?.result?.[0]?.taskId
    if (!taskId) {
      throw new Error(`按短编号 ${tbId} 未查到任务（缺 taskId）`)
    }
  }
  console.error(`taskId : ${taskId}`)

  // 2. 创建富文本 token 并回写自定义字段
  const token = await createRtfToken(`task:${taskId}`, reason)
  if (!token) {
    throw new Error('未拿到 rtfValueToken')
  }
  await updateTaskCustomfield(taskId, DEFECT_REASON_CFID, [
    { title: FIELD_TITLE, metaString: token },
  ])
  return { ok: true, taskId, field: FIELD_TITLE }
}
