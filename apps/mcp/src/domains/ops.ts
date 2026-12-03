/**
 * ops 域工具（1 个）：queryx 服务远程重建。
 * 核心逻辑直接 import 脚本模块（进程内调用，无子进程）。
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { call } from '../toolResult'
import { rebuildQueryx } from '../cli/scripts/queryxUpdate'

export function registerOpsTools(server: McpServer): void {
  server.registerTool(
    'deploy_queryx',
    {
      description:
        '重建指定服务器上的 queryx 服务：SSH 登录 root@<ip>，进入 /opt/queryx/scripts 执行 queryx.sh rebuild。要求本机已配置对该服务器的 SSH 免密登录。queryx 服务端更新后需要重建生效时调用。',
      inputSchema: {
        ip: z.string().describe('目标服务器 IP'),
      },
    },
    async ({ ip }) => call(() => rebuildQueryx(ip)),
  )
}
