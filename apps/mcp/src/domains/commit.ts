/**
 * commit 域工具（1 个）：按公司规范组装 commit message（纯组装，不执行 git）。
 * 核心逻辑直接 import 脚本模块（进程内调用，无子进程）。
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { call } from '../toolResult'
import { composeCommitMessage } from '../cli/scripts/createCommit'

export function registerCommitTools(server: McpServer): void {
  server.registerTool(
    'commit_compose',
    {
      description:
        '按公司规范组装 commit message 并返回文本：`<emoji> <type>: <ticket> <subject>` + body + footer（含 TB-LINK）。type：dev=功能开发（✨ feature）/ fix=缺陷修复（🐛 fix）。任务链接可用 tb_get_task 查询后传入 taskLink。纯组装不落盘不执行 git，git 提交由调用方执行。',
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
      },
    },
    async ({ subject, ticket, type, body, footers, taskLink }) =>
      call(async () => composeCommitMessage({ subject, ticket, type, body, footers, taskLink })),
  )
}
