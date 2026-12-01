/**
 * 任务评论（纯库，无 CLI 副作用）。
 * 被 afterMrTrace 等编排器 import 调用。
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { addTaskComment } from '@easywork/teambition'
import { resolveWorkflowRoot } from './projectRoot'
import { taskFilePath } from './taskMeta'

const MENTION_LIMIT = 30

/** 读取 workflow/<tb-id>/<name>.json，缺失抛错。机器数据(.json)位于 .meta/ 子目录下。 */
export function readWorkflowJson(tbId: string, name: string): Record<string, unknown> {
  const file = taskFilePath(resolve(resolveWorkflowRoot(), tbId), name)
  if (!existsSync(file)) {
    throw new Error(`未找到 ${file}，请确认 ${tbId} 已通过对应步骤落盘`)
  }
  return JSON.parse(readFileSync(file, 'utf8'))
}

/** mr 留痕评论样板（markdown）。 */
function buildMrContent(tbId: string): string {
  const mr = readWorkflowJson(tbId, 'mr.json') as {
    web_url: string
    iid?: number
    assignee?: { name?: string; username?: string }
  }
  const branch = readWorkflowJson(tbId, 'branch.json') as { branch: string }
  const merger = mr.assignee?.name ?? mr.assignee?.username ?? ''
  const iid = mr.iid ?? ''
  const mrLink = mr.web_url ? `[!${iid}](${mr.web_url})` : (mr.web_url ?? '')
  return `**MR**: ${mrLink}\n**分支**： ${branch.branch}\n**合并人**： ${merger}`
}

export interface SendTaskCommentOpts {
  taskId?: string
  tbId?: string
  mr?: boolean
  content?: string
  renderMode?: string
  fileTokens?: string[]
  mentionUserIds?: string[]
}

/**
 * 发表任务评论。失败抛错，由调用方接住。
 * @param opts 评论参数
 */
export async function sendTaskComment(opts: SendTaskCommentOpts): Promise<unknown> {
  const { taskId: taskIdArg, tbId, mr, content, renderMode, fileTokens, mentionUserIds } = opts

  let taskId = taskIdArg
  if (!taskId) {
    if (!tbId) throw new Error('必须提供 --tb-id 或 --task-id 之一')
    taskId = (readWorkflowJson(tbId, 'task.json') as { taskId?: string }).taskId
    if (!taskId) throw new Error(`${tbId}/task.json 中缺少 taskId`)
  }

  let finalContent: string
  if (mr) {
    if (!tbId) {
      throw new Error('--mr 需要从 workflow/<tb-id>/ 读取 mr.json 与 branch.json，必须提供 --tb-id')
    }
    finalContent = buildMrContent(tbId)
  } else {
    if (content === undefined) {
      throw new Error(
        '缺少评论内容：用 --mr 发送固定 mr 留痕评论，或用 --content <评论内容> 自定义',
      )
    }
    finalContent = content
  }

  if (mentionUserIds && mentionUserIds.length > MENTION_LIMIT) {
    throw new Error(
      `--mention-user-ids 超过单次上限 ${MENTION_LIMIT}（当前 ${mentionUserIds.length}）`,
    )
  }

  const payload: {
    content: string
    renderMode: string
    fileTokens?: string[]
    mentionUserIds?: string[]
  } = {
    content: finalContent,
    renderMode: renderMode !== undefined ? renderMode : 'markdown',
  }
  if (fileTokens !== undefined) payload.fileTokens = fileTokens
  if (mentionUserIds !== undefined) payload.mentionUserIds = mentionUserIds

  return addTaskComment(taskId, payload)
}
