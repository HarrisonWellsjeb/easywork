/**
 * skills 约定一致性（契约测试）：仓库根 skills/ 的 SKILL.md 与 MCP tools/list 双向校验，
 * 防止工具改名/参数漂移后约定静默失效——约定与实现的契约本体，见 skills/TOOL_CONTRACT.md。
 * 第三方实现复用约定时，可把本测试的探针逻辑指向自己的 server 端点。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createMcpServer } from '../src/index.js'
import { buildInstructions, fullGuideText, loadSkills } from '../src/skills.js'

/** 建一对连好的 client/server（进程内，不经 stdio）。 */
async function makePair(): Promise<Client> {
  const server = createMcpServer()
  const client = new Client({ name: 'test-client', version: '0.0.0' })
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

/** 调用工具并解析单层 JSON 返回 { ok, data }（toolResult 约定）。 */
async function callJson(
  client: Client,
  name: string,
  args: Record<string, unknown>,
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const res = await client.callTool({ name, arguments: args })
  const raw = (res.content as Array<{ type: 'text'; text: string }>)[0]?.text ?? '{}'
  return JSON.parse(raw)
}

test('SKILL.md 结构合法：frontmatter 完整、命名符合 Agent Skills 约束', () => {
  const skills = loadSkills()
  assert.ok(skills.length >= 6, `场景数不足（${skills.length}）`)
  for (const s of skills) {
    assert.match(s.name, /^[a-z0-9][a-z0-9-]{0,63}$/, `${s.name} 命名不合规`)
    assert.ok(s.description.length > 10, `${s.name} description 过短`)
    assert.ok(s.description.length <= 1024, `${s.name} description 超 1024 字符`)
    assert.ok(s.requiredTools.length > 0, `${s.name} 缺 required-tools`)
    assert.ok(s.body.length > 0, `${s.name} 正文为空`)
  }
})

test('契约：required-tools 全部注册为 MCP 工具（改名即破坏性变更）', async () => {
  const client = await makePair()
  const names = new Set((await client.listTools()).tools.map((t) => t.name))
  for (const s of loadSkills()) {
    for (const tool of s.requiredTools) {
      assert.ok(
        names.has(tool),
        `${s.name} required-tool '${tool}' 未注册（工具改名属破坏性变更，须走别名期，见 skills/TOOL_CONTRACT.md）`,
      )
    }
  }
})

test('正文引用的工具名全部真实存在（防拼写漂移）', async () => {
  const client = await makePair()
  const names = new Set((await client.listTools()).tools.map((t) => t.name))
  const pattern = /\b(?:tb|gl|figma|dingtalk|review|deploy|guide)_[a-z0-9_]+\b/g
  for (const s of loadSkills()) {
    for (const ref of s.body.match(pattern) ?? []) {
      assert.ok(names.has(ref), `${s.name} 正文引用了不存在的工具 '${ref}'`)
    }
  }
})

test('instructions 索引 <2000 字符且覆盖全部场景名', () => {
  const instructions = buildInstructions()
  assert.ok(instructions.length < 2000, `instructions ${instructions.length} 字符，会被宿主截断`)
  for (const s of loadSkills()) {
    assert.ok(instructions.includes(s.name), `instructions 索引缺场景 ${s.name}`)
  }
})

test('guide_flow：省略 name 列清单 / 指定 name 返回全文 / 未知名报错', async () => {
  const client = await makePair()
  const list = await callJson(client, 'guide_flow', {})
  assert.equal(list.ok, true)
  assert.equal((list.data as unknown[]).length, loadSkills().length)

  const one = await callJson(client, 'guide_flow', { name: 'mr-flow' })
  assert.equal(one.ok, true)
  const data = one.data as { content: string; requiredTools: string[] }
  assert.ok(data.content.includes('MR 留痕'), 'mr-flow 全文缺留痕编排')
  assert.ok(data.requiredTools.includes('gl_create_mr'))

  const bad = await client.callTool({ name: 'guide_flow', arguments: { name: 'nope' } })
  assert.equal(bad.isError, true)
})

test('orchestration://guide 全文含全部场景', async () => {
  const client = await makePair()
  const res = await client.readResource({ uri: 'orchestration://guide' })
  const text = res.contents.map((c) => ('text' in c ? c.text : '')).join('')
  const guide = fullGuideText()
  assert.equal(text, guide)
  for (const s of loadSkills()) {
    assert.ok(text.includes(`## ${s.name}`), `resource 全文缺场景 ${s.name}`)
  }
})
