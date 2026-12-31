/**
 * e2e 域工具：e2e_upload_report——把 run 证据链整体上报到 easywork 管理台（apps/console）。
 * 服务端按 REPORT_SCHEMA v1 核心契约校验入库；管理台地址与 token 经 MCP env 注入。
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { call } from '../toolResult'
import { resolveConsoleUrl, uploadRun } from '../cli/scripts/e2eUpload'
import { readUserTokenFile, resolveBrokerUrl } from '@easywork/shared'

/** 登录态钉钉 accessToken（未登录钉钉返回 undefined——匿名上报）。 */
function dingtalkUploaderToken(): string | undefined {
  const dingtalk = readUserTokenFile()?.['dingtalk'] as { accessToken?: unknown } | undefined
  return typeof dingtalk?.['accessToken'] === 'string' && dingtalk['accessToken']
    ? dingtalk['accessToken']
    : undefined
}

export function registerE2eTools(server: McpServer): void {
  server.registerTool(
    'e2e_upload_report',
    {
      description:
        '把 e2e run 证据链整体上报到 easywork 管理台：<runDir> 下的 report.json 与 attachments/（截图/视频/日志）一次入库，服务端按 REPORT_SCHEMA v1 校验，重复上报按 runId 覆盖修正。visibility=public 表示该 run 对公网追踪展示开放（缺省 internal 仅内部可见）。已钉钉登录（dingtalk_login）时自动附上报人身份，管理台校验后记为 uploader。管理台与 broker 同机部署：地址自动取 broker 配置的主机 + 钉死的 3100 端口，无需额外配置（EASYWORK_CONSOLE_URL env 可覆盖）。本地人读报告用 npx easywork-e2e-report 渲染；留痕到 Teambition 任务用 tb_add_task_comment 附件上传——两条交付通道互不影响。',
      inputSchema: {
        runDir: z
          .string()
          .describe('e2e run 目录（含 report.json，如 .yunqudev/e2e/20261228-143025-a1b2）'),
        visibility: z.enum(['internal', 'public']).optional().describe('公开性，缺省 internal'),
      },
    },
    async ({ runDir, visibility }) =>
      call(async () => {
        const broker = resolveBrokerUrl()
        if (!broker) {
          return {
            configured: false,
            hint: '未获取到 broker 地址：设 EASYWORK_BROKER_URL（或 dingtalk_login 一次写入登录态）后可用——管理台与 broker 同机，端口固定 3100',
          }
        }
        const baseUrl = process.env.EASYWORK_CONSOLE_URL ?? resolveConsoleUrl(broker)
        return uploadRun(runDir, {
          baseUrl,
          visibility,
          uploaderToken: dingtalkUploaderToken(),
        })
      }),
  )
}
