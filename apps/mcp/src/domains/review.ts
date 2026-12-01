/**
 * review 域工具（2 个）：review 报告落盘 + commit 门禁校验。
 * 报告是本地工件（项目 .yunqudev/reviews/），供 commit_create 强制门禁消费。
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { run, fmt, text } from '../spawn'

export function registerReviewTools(server: McpServer): void {
  server.registerTool(
    'review_save_report',
    {
      description:
        '把对已暂存改动（git diff --cached）的 code review 结论落盘为报告（项目 .yunqudev/reviews/ 下，供 commit_create 门禁校验）。reviewedFiles 必须覆盖全部 staged 文件，否则拒绝落盘。前端项目必须带 tdd 字段：走了 TDD 传 { applied: true, evidence }；未走传 { applied: false, exemptReason }（no-test-infra/non-frontend/no-behavior-change/user-optout）。提交前完成 review 后调用本工具。',
      inputSchema: {
        verdict: z.enum(['approved', 'changes-requested']),
        summary: z.string().describe('review 总结（结论与整体评价）'),
        reviewedFiles: z
          .array(z.string())
          .describe('本次 review 过的文件列表（须覆盖全部 staged 文件）'),
        issues: z
          .array(
            z.object({
              severity: z.enum(['P0', 'P1', 'P2', 'P3']).describe('P0 阻断 / P1 重要 / P2 / P3'),
              file: z.string(),
              line: z.number().optional(),
              note: z.string().describe('问题描述'),
              resolved: z.boolean().describe('该问题是否已在本次改动中修复'),
            }),
          )
          .optional()
          .describe('发现的问题列表（P0/P1 未 resolved 会阻断 commit）'),
        tdd: z
          .object({
            applied: z.boolean().describe('是否走了 TDD（RED→GREEN）'),
            evidence: z
              .string()
              .optional()
              .describe('applied=true 必填：行为契约/测试文件/RED→GREEN 简述'),
            exemptReason: z
              .enum(['no-test-infra', 'non-frontend', 'no-behavior-change', 'user-optout'])
              .optional()
              .describe('applied=false 必填：豁免原因'),
            exemptNote: z.string().optional().describe('豁免补充说明'),
          })
          .optional()
          .describe('TDD 证据或豁免（前端项目必填）'),
      },
    },
    async ({ verdict, summary, reviewedFiles, issues, tdd }) => {
      const args = ['--verdict', verdict, '--summary', summary]
      for (const f of reviewedFiles) args.push('--reviewed-file', f)
      for (const i of issues ?? []) args.push('--issue', JSON.stringify(i))
      if (tdd) args.push('--tdd', JSON.stringify(tdd))
      return text(fmt(await run('saveReview.js', args)))
    },
  )

  server.registerTool(
    'review_check_gate',
    {
      description:
        '校验 commit 门禁当前是否通过：读取项目 .yunqudev/reviews/ 最新报告，检查（1）报告存在（2）reviewedFiles 覆盖当前全部 staged 文件（3）无未解决的 P0/P1 问题（4）前端项目需含 TDD 证据/豁免。只查询不拦截；commit_create 提交时会自动做同样的强制校验，想在提交前预检时调用本工具。',
      inputSchema: {},
    },
    async () => text(fmt(await run('checkGate.js', []))),
  )
}
