/**
 * getTaskComments — 拉取 Teambition 任务评论（正文 markdown/html、创建人、时间、附件信息），
 * 可选下载评论附件（评论文件 + 富文本内联附件）到本地目录。
 *
 * 评论文件下载走 /v3/work/query 换签名链接，需应用开通 tb-core:teambition:work:get；
 * 未开通时附件以 skipped 返回（含原因），评论列表不受影响。
 */
import { getTaskDetail, getTaskComments, downloadCommentAttachments } from '@easywork/teambition'
import type { TbTaskComment, RtfDownloadReport } from '@easywork/teambition'
import { resolve } from 'node:path'

/** getTaskComments options。 */
export interface GetTaskCommentsOptions {
  /** 必填。任务短编号（形如 LTNQ-19995） */
  task: string
  /** 可选。附件落盘目录；给定时下载评论文件与富文本附件，缺省只拉评论列表 */
  downloadDir?: string
}

/** getTaskComments 返回（评论列表 + 附件下载报告）。 */
export interface GetTaskCommentsResult {
  taskId: string
  /** 评论数 */
  count: number
  comments: TbTaskComment[]
  dir?: string
  /** 评论文件附件下载报告（仅 downloadDir 给定时） */
  files?: RtfDownloadReport
  /** 富文本内联附件下载报告（仅 downloadDir 给定时） */
  inline?: RtfDownloadReport
  /** 未能下载的附件与原因（如应用未开通 work:get 权限） */
  skipped?: Array<{ file: string; reason: string }>
}

/**
 * 拉取任务评论：短编号换 taskId → 活动流拉全部评论 →（可选）下载附件。
 * 过程信息走 stderr；结果以返回值交给域层。
 * @param options 见 GetTaskCommentsOptions
 */
export async function getTaskCommentsForTask(
  options: GetTaskCommentsOptions,
): Promise<GetTaskCommentsResult> {
  const task = String(options.task ?? '').trim()
  if (!task) {
    throw new Error('缺少必填参数：task（任务短编号，形如 LTNQ-19995）')
  }

  const detail = (await getTaskDetail(task)) as { result?: Record<string, unknown>[] }
  const task0 = detail?.result?.[0]
  if (!task0?.taskId) {
    throw new Error(`未命中任务：${task}`)
  }
  const taskId = String(task0.taskId)
  console.error(`taskId : ${taskId}`)

  const comments = await getTaskComments(taskId)
  console.error(`评论数 : ${comments.length}`)

  const result: GetTaskCommentsResult = { taskId, count: comments.length, comments }
  if (options.downloadDir !== undefined && String(options.downloadDir).trim() !== '') {
    const dir = resolve(String(options.downloadDir))
    result.dir = dir
    const report = await downloadCommentAttachments(comments, dir)
    result.files = report.files
    result.inline = report.inline
    result.skipped = report.skipped
    console.error(
      `附件   : 文件 ${report.files.downloaded.length} / 内联 ${report.inline.downloaded.length} / 跳过 ${report.skipped.length}`,
    )
  }
  return result
}
