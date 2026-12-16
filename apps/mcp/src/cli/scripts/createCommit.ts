/**
 * composeCommitMessage — 按公司规范组装 commit-msg 的纯函数（零副作用）。
 *
 * 被 MCP commit_compose 工具直接 import 调用；git 操作（暂存/提交）由调用方执行。
 * message 格式：首行 <emoji> <type>: <ticket> <subject>，body 与 footer（含 TB-LINK）
 * 可选，各段空行分隔。
 */

/** 组装 commit message 的输入参数。 */
export interface ComposeCommitInput {
  /** 提交主题简述。 */
  subject: string
  /** 关联工单短编号（如 LTNQ-19978）。 */
  ticket: string
  /** 提交类型：dev 新功能 / fix 缺陷修复。 */
  type: 'dev' | 'fix'
  /** 详细描述（可选）。 */
  body?: string
  /** 额外页脚行（可选，可多条）。 */
  footers?: string[]
  /** Teambition 任务链接（可选，自动转成 TB-LINK 页脚）。 */
  taskLink?: string
}

/** 组装 commit message 的返回值。 */
export interface ComposeCommitResult {
  /** 组装出的完整 commit message。 */
  message: string
}

/** TYPE_MAP 表项。 */
interface TypeMapping {
  emoji: string
  commitType: string
}

/** 分支 type → emoji + commit-msg type。 */
const TYPE_MAP: Record<'dev' | 'fix', TypeMapping> = {
  dev: { emoji: '✨', commitType: 'feature' },
  fix: { emoji: '🐛', commitType: 'fix' },
}

/**
 * 按公司规范组装规范 commit-msg。
 *
 * 参数缺失或 type 非法 throw（中文错误信息）。
 * @param input 组装参数（subject/ticket/type 必填，其余可选）
 * @returns 组装出的完整 message
 */
export function composeCommitMessage(input: ComposeCommitInput): ComposeCommitResult {
  const { subject, ticket, type } = input
  if (!subject || !ticket || !type) {
    throw new Error('参数校验失败：subject、ticket、type 必填')
  }
  const mapping = TYPE_MAP[type]
  if (!mapping) {
    throw new Error(`参数校验失败：未知的 type：${type}（仅支持 dev / fix）`)
  }

  // 合并 footer：外部传入的 footers + TB-LINK（taskLink 提供）
  const allFooters = [...(input.footers ?? [])]
  if (input.taskLink) {
    allFooters.push(`TB-LINK: ${input.taskLink}`)
  }
  const footer = allFooters.join('\n')

  // 组装 commit-msg：首行 <emoji> <type>: <ticket> <subject>，body 与 footer 可选，各段间空行分隔
  const message = [
    `${mapping.emoji} ${mapping.commitType}: ${ticket} ${subject}`,
    input.body ?? '',
    footer,
  ]
    .filter(Boolean)
    .join('\n\n')

  return { message }
}
