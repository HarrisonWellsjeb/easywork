#!/usr/bin/env node
/**
 * 发表任务评论（CLI 调试入口 + 核心函数）。
 * 用法: node addTaskComment.js --tb-id <短编号> [--mr | --content <评论内容>]
 */
import { sendTaskComment, type SendTaskCommentOpts } from '../utils/addTaskComment'

/** addTaskComment 工具 options（camelCase，与 utils 层 SendTaskCommentOpts 一致）。 */
export type AddTaskCommentOptions = SendTaskCommentOpts

const USAGE =
  '用法: node addTaskComment.js --tb-id <短编号> [--mr | --content <评论内容>] [--render-mode <格式>] [--file-tokens a,b] [--mention-user-ids a,b]\n' +
  '      node addTaskComment.js --content <评论内容> --task-id <长id>'

/**
 * 发表任务评论核心函数。
 * @param options.taskId 可选，任务长 id
 * @param options.tbId 可选，任务短编号（如 LTNQ-19995）
 * @param options.mr 可选，为 true 时读取 workflow/<tbId>/ 下 mr.json、branch.json 生成评论内容
 * @param options.content 可选，显式评论内容（与 mr 二选一）
 * @param options.renderMode 可选，评论渲染格式
 * @param options.fileTokens 可选，附件文件 token 列表
 * @param options.mentionUserIds 可选，需要 @ 的用户 id 列表
 * @returns 评论发送结果对象（由 utils 层 sendTaskComment 返回）
 */
export async function addTaskCommentTool(options: AddTaskCommentOptions): Promise<unknown> {
  if (!options.tbId && !options.taskId) {
    throw new Error(`${USAGE}\n缺少必填参数：--tb-id 或 --task-id 至少提供一个`)
  }
  return sendTaskComment(options)
}
