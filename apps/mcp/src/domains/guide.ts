/**
 * guide 域工具（1 个）：guide_flow——skills 约定场景全文的必达通道。
 * instructions 只放索引（宿主普遍截断），全文经本工具按需获取；省略 name 返回场景清单。
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { call } from '../toolResult'
import { getSkill, loadSkills } from '../skills'

export function registerGuideTools(server: McpServer): void {
  server.registerTool(
    'guide_flow',
    {
      description:
        '返回 skills 约定中指定场景的完整工具编排指南（工具顺序、参数取值、留痕格式、产物路径），省略 name 则返回全部场景清单（name + 适用时机 + 依赖工具）。开始执行 MR 提交、批量缺陷修复、测试计划验证、Figma 还原、commit 门禁、附件落盘等 easywork 场景前，用本工具取对应场景全文再编排。',
      inputSchema: {
        name: z
          .string()
          .optional()
          .describe(
            `场景名（${loadSkills()
              .map((s) => s.name)
              .join(' / ')}），省略则返回场景清单`,
          ),
      },
    },
    async ({ name }) =>
      call(async () => {
        if (!name) {
          return loadSkills().map(({ name: n, description, requiredTools }) => ({
            name: n,
            description,
            requiredTools,
          }))
        }
        const skill = getSkill(name)
        return {
          name: skill.name,
          description: skill.description,
          requiredTools: skill.requiredTools,
          content: skill.body,
        }
      }),
  )
}
