/**
 * commit 域工具（1 个）：按公司规范组装 commit message 并提交已暂存改动。
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { run, fmt, text } from '../spawn'

export function registerCommitTools(server: McpServer): void {
  server.registerTool(
    'commit_create',
    {
      description:
        '按公司规范组装 commit message 并提交已暂存的改动。message 格式：`<emoji> <type>: <ticket> <subject>` + body + footer（含 TB-LINK）。前置条件：（1）已 git add 暂存本次改动（本工具只提交 staged 内容）；（2）已用 review_save_report 落盘 review 报告且通过门禁（覆盖 staged、无未解决 P0/P1、前端项目含 TDD 证据）。任务链接可用 tb_get_task 查询后传入 taskLink。',
      inputSchema: {
        subject: z.string().describe('commit 简述（不带 emoji/type/ticket 前缀，纯内容）'),
        ticket: z.string().describe('任务短编号（形如 LTNQ-19995）'),
        type: z.enum(['dev', 'fix']).describe('dev=功能开发（✨ feature）/ fix=缺陷修复（🐛 fix）'),
        body: z.string().optional().describe('详细描述（可选）'),
        footers: z
          .array(z.string())
          .optional()
          .describe('额外 footer 行（可选，如 REVIEWED-BY: 张三）'),
        taskLink: z
          .string()
          .optional()
          .describe('Teambition 任务链接（可选，缺省不带 TB-LINK footer）'),
        dryRun: z.boolean().optional().describe('只组装 message 不执行 git commit'),
      },
    },
    async ({ subject, ticket, type, body, footers, taskLink, dryRun }) => {
      const args = ['--subject', subject, '--ticket', ticket, '--type', type]
      if (body) args.push('--body', body)
      for (const f of footers ?? []) args.push('--footer', f)
      if (taskLink) args.push('--task-link', taskLink)
      if (dryRun) args.push('--dry-run')
      return text(fmt(await run('createCommit.js', args)))
    },
  )
}
