/**
 * McpServer 工厂：注册全部域工具；stdio 与 HTTP 两种传输共用（HTTP 每 session 一个实例）。
 *
 * instructions 只放 skills 场景索引（宿主普遍截断 instructions，Claude Code 4096 / Grok
 * ~2048 字符），场景全文必达通道是 guide_flow 工具，resource 为第二通道——三者同源于
 * 仓库根 skills/（见 src/skills.ts 与 skills/TOOL_CONTRACT.md）。
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTeambitionTools } from './domains/teambition'
import { registerGitLabTools } from './domains/gitlab'
import { registerReviewTools } from './domains/review'
import { registerFigmaTools } from './domains/figma'
import { registerDingTalkTools } from './domains/dingtalk'
import { registerOpsTools } from './domains/ops'
import { registerE2eTools } from './domains/e2e'
import { registerGuideTools } from './domains/guide'
import { buildInstructions, fullGuideText } from './skills'

const __dirname = dirname(fileURLToPath(import.meta.url))

/** 读本包版本（产物态 dist/server.js → ../package.json；开发态 src/ → ../package.json 同样成立）。 */
function readVersion(): string {
  try {
    return String(JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8')).version)
  } catch {
    return '0.0.0'
  }
}

/** 组装完整 McpServer（注册全部域工具）；测试经 InMemoryTransport 复用本工厂。 */
export function createMcpServer(): McpServer {
  // instructions 随 initialize 握手自动下发（宿主普遍拼进 system prompt，但有截断）：
  // 只放索引，场景全文经 guide_flow 工具 / resource 获取
  const server = new McpServer(
    { name: 'easywork-mcp', version: readVersion() },
    { instructions: buildInstructions() },
  )
  registerTeambitionTools(server)
  registerGitLabTools(server)
  registerReviewTools(server)
  registerFigmaTools(server)
  registerDingTalkTools(server)
  registerOpsTools(server)
  registerE2eTools(server)
  registerGuideTools(server)
  // 编排指南 resource：instructions / guide_flow 之外的第三通道，宿主 agent 可按需主动读取
  server.registerResource(
    'agent-orchestration',
    'orchestration://guide',
    {
      title: '工具编排指南（skills 约定全文）',
      description: '全部场景编排全文：MR 流程 / 门禁 / 批量缺陷修复 / 测试计划 / Figma 路由',
      mimeType: 'text/markdown',
    },
    async () => ({
      contents: [
        { uri: 'orchestration://guide', mimeType: 'text/markdown', text: fullGuideText() },
      ],
    }),
  )
  return server
}
