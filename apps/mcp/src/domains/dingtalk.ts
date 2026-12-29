/**
 * dingtalk 域工具（2 个）：登录、钉钉文档导出。
 * 核心逻辑直接 import 脚本模块（进程内调用，无子进程）。
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { call } from '../toolResult'
import { loginDingTalk, startLoginDingTalk, pollLoginDingTalk } from '../cli/scripts/login-dingtalk'
import { fetchDingTalkDoc } from '../cli/scripts/dingtalkDoc'
import { isHttpMode } from '../httpTransport'

/**
 * login 工具统一入口：无 loginId 时 stdio 单步 / http 两步第一步；
 * 带 loginId 时（仅 http）两步第二步，等待授权码并写入登录态。
 */
function handleLogin(
  loginId: string | undefined,
  start: () => Promise<{ loginId: string; authorizeUrl: string }>,
  poll: (id: string) => Promise<unknown>,
  stepLogin: () => Promise<unknown>,
): Promise<unknown> {
  if (loginId) {
    if (!isHttpMode()) throw new Error('loginId 仅 HTTP 模式支持（stdio 登录为单步式，无需携带）')
    return poll(loginId)
  }
  if (isHttpMode()) {
    return start().then((r) => ({
      ...r,
      next: '请把 authorizeUrl 给用户在浏览器打开，完成后携带 loginId 再次调用本工具确认',
    }))
  }
  return stepLogin()
}

export function registerDingTalkTools(server: McpServer): void {
  server.registerTool(
    'dingtalk_login',
    {
      description:
        '登录钉钉（OAuth）：stdio 模式自动打开浏览器完成授权；HTTP 模式为两步式——首调返回 authorizeUrl 与 loginId，用户授权后携带 loginId 再调确认。登录态全局共享、自动刷新。dingtalk_doc 返回鉴权失败时调用本工具。',
      inputSchema: {
        loginId: z.string().optional().describe('两步式登录第二步：传首调返回的 loginId'),
      },
    },
    async ({ loginId }) =>
      call(() => handleLogin(loginId, startLoginDingTalk, pollLoginDingTalk, loginDingTalk)),
  )

  server.registerTool(
    'dingtalk_doc',
    {
      description:
        '导出钉钉文档为 Markdown 内容返回。支持传入任意钉钉文档/钉盘/知识库 URL（含 /nodes/{id}、document/edit?docKey=...、document/preview?dentryKey=... 等或含链接的分享文案）、dentryUuid/docKey/dentryKey 或文档名（按名搜索）；在线文档与钉盘上传文件均可（自动分流：在线文档走 export 转换，钉盘文件走 OSS 原始下载）。需要读钉钉文档内容做需求分析/接入时调用。',
      inputSchema: {
        url: z
          .string()
          .describe('钉钉文档/钉盘/知识库 URL、dentryUuid / docKey / dentryKey 或文档名'),
      },
    },
    async ({ url }) => call(() => fetchDingTalkDoc(url)),
  )
}
