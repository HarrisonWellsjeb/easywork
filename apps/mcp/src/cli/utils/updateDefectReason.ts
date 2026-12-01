/**
 * 缺陷原因字段更新（纯库，无 CLI 副作用）。
 * 被 afterMrTrace 等编排器 import 调用。
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRtfToken, updateTaskCustomfield, DEFECT_REASON_CFID } from '@easywork/teambition'
import { resolveWorkflowRoot } from './projectRoot'

const DEFECT_SFC_NAME = '缺陷'
const FIELD_TITLE = '缺陷原因和修复方案'

/** 读 workflow/<tb-id>/defect.md，缺失/空抛错。 */
function readDefectMarkdown(tbId: string): string {
  const defectFile = resolve(resolveWorkflowRoot(), tbId, 'defect.md')
  if (!existsSync(defectFile)) {
    throw new Error(
      `未找到 ${defectFile}，请在 start「分析代码」阶段写入缺陷原因/修复方案（markdown）`,
    )
  }
  const markdown = readFileSync(defectFile, 'utf8').trim()
  if (!markdown) throw new Error(`${defectFile} 内容为空`)
  return markdown
}

export interface WriteDefectResult {
  skipped: boolean
  reason?: string
  res?: unknown
}

/**
 * 更新「缺陷原因和修复方案」字段。失败抛错。
 * 非缺陷任务返回 { skipped: true, reason }，调用方应视为成功跳过。
 * @param tbId 任务短编号
 */
export async function writeDefectReason(tbId: string): Promise<WriteDefectResult> {
  if (!tbId) throw new Error('缺少必填参数：--tb-id')

  const { readWorkflowJson } = await import('./addTaskComment')
  const task = readWorkflowJson(tbId, 'task.json') as { sfcName?: string; taskId?: string }
  if (task.sfcName !== DEFECT_SFC_NAME) {
    return {
      skipped: true,
      reason: `非缺陷任务（sfcName=${task.sfcName || '未知'}），无需更新缺陷原因字段，跳过`,
    }
  }

  const taskId = task.taskId
  if (!taskId) throw new Error(`${tbId}/task.json 中缺少 taskId`)

  const markdown = readDefectMarkdown(tbId)

  const token = await createRtfToken(`task:${taskId}`, markdown)
  if (!token) throw new Error('未拿到 rtfValueToken')

  const res = await updateTaskCustomfield(taskId, DEFECT_REASON_CFID, [
    { title: FIELD_TITLE, metaString: token },
  ])
  return { skipped: false, res }
}
