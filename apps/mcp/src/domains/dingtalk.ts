/**
 * dingtalk 域工具（2 个）：登录、钉钉文档导出。
 * 核心逻辑直接 import 脚本模块（进程内调用，无子进程）。
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { call } from '../toolResult'
import { loginDingtalk } from '../cli/scripts/login-dingtalk'
import { fetchDingtalkDoc } from '../cli/scripts/dingtalkDoc'

export function registerDingtalkTools(server: McpServer): void {
  server.registerTool(
    'dingtalk_login',
    {
      description:
        '登录钉钉（OAuth）：自动打开浏览器完成授权，登录态写入 ~/.easywork/user-token.json（全局共享、自动刷新）。dingtalk_doc 返回鉴权失败时调用本工具。',
      inputSchema: {},
    },
    async () => call(() => loginDingtalk()),
  )

  server.registerTool(
    'dingtalk_doc',
    {
      description:
        '导出钉钉文档为 Markdown。支持传入文档 URL、nodeId 或文档名（按名搜索）；在线文档与钉盘上传文件均可（自动分流：在线文档走 export 转换，钉盘文件走 OSS 原始下载）。需要读钉钉文档内容做需求分析/接入时调用。',
      inputSchema: {
        url: z.string().describe('钉钉文档 URL / nodeId / 文档名'),
        out: z.string().optional().describe('输出 markdown 文件路径（缺省返回内容本身）'),
      },
    },
    async ({ url, out }) => call(() => fetchDingtalkDoc(url, out)),
  )
}
