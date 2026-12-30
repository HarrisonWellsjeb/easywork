/**
 * MCP 层测试：经 SDK Client + InMemoryTransport 进程内验证工具注册与关键工具行为。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createMcpServer } from '../src/index.js'

/** 预期的 44 个原子工具全名单（43 域工具 + guide_flow）。 */
const EXPECTED_TOOLS = [
  'tb_login',
  'tb_list_my_projects',
  'tb_resolve_user_id',
  'tb_get_task',
  'tb_search_sprints',
  'tb_query_tasks',
  'tb_create_task',
  'tb_download_task_files',
  'tb_get_task_comments',
  'tb_download_comment_files',
  'tb_add_task_comment',
  'tb_update_task_status',
  'tb_update_task',
  'tb_update_task_executor',
  'tb_update_defect_reason',
  'tb_list_testplans',
  'tb_get_testplan_cases',
  'tb_create_testplan_group',
  'tb_create_testcase',
  'tb_update_testcase_status',
  'tb_add_testcase_comment',
  'tb_link_testcase_defect',
  'gl_login',
  'gl_merge_members',
  'gl_create_mr',
  'gl_get_mr',
  'gl_list_mrs',
  'gl_update_mr',
  'gl_list_commits',
  'gl_mr_threads',
  'gl_reply_thread',
  'review_check_report',
  'figma_login',
  'figma_analyze',
  'figma_to_code',
  'figma_inspect',
  'figma_export_image',
  'figma_list_files',
  'figma_search_nodes',
  'dingtalk_login',
  'dingtalk_doc',
  'deploy_queryx',
  'e2e_upload_report',
  'guide_flow',
]

/** 建一对连好的 client/server（进程内，不经 stdio）。 */
async function makePair(): Promise<Client> {
  const server = createMcpServer()
  const client = new Client({ name: 'test-client', version: '0.0.0' })
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

test('全部 44 个原子工具注册', async () => {
  const client = await makePair()
  const res = await client.listTools()
  const names = res.tools.map((t) => t.name).sort()
  assert.deepEqual(names, [...EXPECTED_TOOLS].sort())

  const byName = new Map(res.tools.map((t) => [t.name, t]))
  const updateTaskSchema = byName.get('tb_update_task')?.inputSchema
  const updateTaskProps = (updateTaskSchema?.properties ?? {}) as Record<string, unknown>
  const updateTaskRequired = (updateTaskSchema?.required ?? []) as string[]
  assert.ok(
    'tbId' in updateTaskProps &&
      'taskId' in updateTaskProps &&
      'content' in updateTaskProps &&
      'note' in updateTaskProps,
  )
  assert.equal(updateTaskRequired.length, 0)
})

test('工具描述不为空（description 自洽是原子工具的核心约定）', async () => {
  const client = await makePair()
  const res = await client.listTools()
  for (const t of res.tools) {
    assert.ok(t.description && t.description.length > 20, `${t.name} 缺有效 description`)
    // 不允许出现状态机流程术语（原子化原则）
    assert.ok(
      !/auto 步骤|标记.*done|progress\.json/.test(t.description ?? ''),
      `${t.name} 描述含流程术语`,
    )
  }
})

test('instructions 只放场景索引（<2000 字符防宿主截断），全文经 guide_flow/resource', async () => {
  const client = await makePair()
  // instructions 通道：initialize 握手自动下发，但宿主普遍截断（Claude Code 4096 / Grok ~2048），只放索引
  const instructions = client.getInstructions()
  assert.ok(
    instructions && instructions.includes('guide_flow'),
    'instructions 未含 guide_flow 引导',
  )
  assert.ok(
    instructions !== undefined && instructions.length < 2000,
    `instructions 过长（${instructions?.length ?? 0} 字符），会被宿主截断`,
  )
  // resource 通道：全文仍可按需读取
  const res = await client.readResource({ uri: 'orchestration://guide' })
  const text = res.contents.map((c) => ('text' in c ? c.text : '')).join('')
  assert.ok(text.includes('MR 留痕'))
  assert.ok(text.includes('批量缺陷修复'))
})

test('tb_get_task 缺必填参数 → 工具级错误', async () => {
  const client = await makePair()
  const res = await client.callTool({ name: 'tb_get_task', arguments: {} })
  assert.equal(res.isError, true)
})

/** 调用纯校验工具并解析单层 JSON 返回 { ok, data }。 */
async function checkReport(
  client: Client,
  args: Record<string, unknown>,
): Promise<{
  ok: boolean
  data: {
    ok: boolean
    reviewGate: { reason: string }
    tddGate: { ok: boolean; reason?: string }
    isFrontend: boolean
    isFrontendSource: string
  }
}> {
  const res = await client.callTool({ name: 'review_check_report', arguments: args })
  assert.notEqual(res.isError, true)
  const outer = JSON.parse(String((res.content as Array<{ text: string }>)[0].text)) as {
    ok: boolean
    data: {
      ok: boolean
      reviewGate: { reason: string }
      tddGate: { ok: boolean; reason?: string }
      isFrontend: boolean
      isFrontendSource: string
    }
  }
  assert.equal(outer.ok, true)
  return { ok: outer.ok, data: outer.data }
}

test('review_check_report 通过（报告覆盖 staged、非前端）', async () => {
  const client = await makePair()
  const r = await checkReport(client, {
    stagedFiles: ['a.txt'],
    report: { verdict: 'approved', summary: 'ok', reviewedFiles: ['a.txt'] },
  })
  assert.equal(r.data.ok, true)
  assert.equal(r.data.isFrontend, false)
})

test('review_check_report 未覆盖 staged → uncovered-files', async () => {
  const client = await makePair()
  const r = await checkReport(client, {
    stagedFiles: ['a.txt', 'b.txt'],
    report: { verdict: 'approved', summary: 'ok', reviewedFiles: ['a.txt'] },
  })
  assert.equal(r.data.ok, false)
  assert.equal(r.data.reviewGate.reason, 'uncovered-files')
})

test('review_check_report 报告为空入参缺 report 字段不行 —— 无报告场景用 P0 阻断表达', async () => {
  const client = await makePair()
  // 工具为纯函数：不存在「无报告」场景，缺必填 report 走参数校验 → 工具级错误
  const res = await client.callTool({ name: 'review_check_report', arguments: { stagedFiles: [] } })
  assert.equal(res.isError, true)
})

test('review_check_report P0 未解决问题 → blocking-issues', async () => {
  const client = await makePair()
  const r = await checkReport(client, {
    stagedFiles: ['a.txt'],
    report: {
      verdict: 'changes-requested',
      summary: '有阻断问题',
      reviewedFiles: ['a.txt'],
      issues: [{ severity: 'P0', file: 'a.txt', note: 'x', resolved: false }],
    },
  })
  assert.equal(r.data.ok, false)
  assert.equal(r.data.reviewGate.reason, 'blocking-issues')
})

test('review_check_report 前端项目缺 tdd → no-tdd（显式 isFrontend=true）', async () => {
  const client = await makePair()
  const r = await checkReport(client, {
    stagedFiles: ['a.txt'],
    report: { verdict: 'approved', summary: 'ok', reviewedFiles: ['a.txt'] },
    isFrontend: true,
  })
  assert.equal(r.data.ok, false)
  assert.equal(r.data.tddGate.reason, 'no-tdd')
  assert.equal(r.data.isFrontend, true)
  assert.equal(r.data.isFrontendSource, 'explicit')
})

/** 经指向入口文件的软链启动子进程，发 initialize，断言有响应（模拟 npx / 全局 bin 软链场景）。 */
test('软链方式启动入口仍能连上 stdio', async () => {
  const entryPath = fileURLToPath(new URL('../src/index.ts', import.meta.url))
  const dir = mkdtempSync(join(tmpdir(), 'mcp-symlink-'))
  const linkPath = join(dir, 'easywork-mcp-link')
  symlinkSync(entryPath, linkPath)
  try {
    const child = spawn(process.execPath, ['--import', 'tsx', linkPath], {
      stdio: ['pipe', 'pipe', 'inherit'],
      cwd: dirname(fileURLToPath(import.meta.url)) + '/..',
    })
    const initReq =
      '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"t","version":"1"}}}\n'
    const result = await new Promise<string>((resolve, reject) => {
      let out = ''
      const timer = setTimeout(() => reject(new Error(`超时未响应 out=${out}`)), 10000)
      child.stdout.on('data', (chunk: Buffer) => {
        out += chunk.toString()
        if (out.includes('"id":1')) {
          clearTimeout(timer)
          resolve(out)
        }
      })
      child.on('error', (err) => {
        clearTimeout(timer)
        reject(err)
      })
      child.on('exit', (code) => {
        clearTimeout(timer)
        reject(new Error(`进程提前退出 code=${code} out=${out}`))
      })
      child.stdin.on('error', () => {})
      child.stdin.write(initReq)
    })
    assert.ok(result.includes('"serverInfo"'))
    child.kill()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
