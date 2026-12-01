/**
 * MCP 层测试：经 SDK Client + InMemoryTransport 进程内验证工具注册与关键工具行为。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execSync } from 'node:child_process'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createMcpServer } from '../src/index.js'

/** 预期的 20 个原子工具全名单。 */
const EXPECTED_TOOLS = [
  'tb_login',
  'tb_get_task',
  'tb_add_task_comment',
  'tb_update_task_status',
  'tb_update_defect_reason',
  'gl_login',
  'gl_merge_members',
  'gl_create_mr',
  'gl_get_mr',
  'gl_list_commits',
  'gl_mr_threads',
  'gl_reply_thread',
  'review_save_report',
  'review_check_gate',
  'commit_create',
  'figma_login',
  'figma_to_code',
  'dingtalk_login',
  'dingtalk_doc',
  'deploy_queryx',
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

/** 建一个临时 git 仓库（含一个 staged 文件），返回仓库目录。 */
function makeTempRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'mcp-test-'))
  execSync('git init -q .', { cwd: dir })
  execSync('git config user.email t@t.local', { cwd: dir })
  execSync('git config user.name t', { cwd: dir })
  writeFileSync(join(dir, 'a.txt'), 'hello\n')
  execSync('git add a.txt', { cwd: dir })
  return dir
}

test('全部 20 个原子工具注册', async () => {
  const client = await makePair()
  const res = await client.listTools()
  const names = res.tools.map((t) => t.name).sort()
  assert.deepEqual(names, [...EXPECTED_TOOLS].sort())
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

test('tb_get_task 缺必填参数 → 工具级错误', async () => {
  const client = await makePair()
  const res = await client.callTool({ name: 'tb_get_task', arguments: {} })
  assert.equal(res.isError, true)
})

test('review 闭环：save_report → check_gate 通过（非前端项目）', async () => {
  const repo = makeTempRepo()
  const prevRoot = process.env.YQ_PROJECT_ROOT
  process.env.YQ_PROJECT_ROOT = repo
  try {
    const client = await makePair()

    // 1. 落盘报告（reviewedFiles 覆盖 staged）
    const save = await client.callTool({
      name: 'review_save_report',
      arguments: {
        verdict: 'approved',
        summary: 'ok',
        reviewedFiles: ['a.txt'],
      },
    })
    // 工具返回双层 JSON：外层 fmt（{ok,code,stdout,stderr}），内层为 saveReview.js stdout
    const outer = JSON.parse(String((save.content as Array<{ text: string }>)[0].text)) as {
      ok: boolean
      stdout: string
    }
    assert.equal(outer.ok, true)
    const parsed = JSON.parse(outer.stdout) as { ok: boolean; path: string }
    assert.equal(parsed.ok, true)
    assert.ok(parsed.path.startsWith(join(repo, '.yunqudev', 'reviews')))
    assert.ok(existsSync(parsed.path))
    const report = JSON.parse(readFileSync(parsed.path, 'utf8')) as { reviewedFiles: string[] }
    assert.deepEqual(report.reviewedFiles, ['a.txt'])

    // 2. 门禁校验通过
    const gate = await client.callTool({ name: 'review_check_gate', arguments: {} })
    const gateJson = JSON.parse(String((gate.content as Array<{ text: string }>)[0].text)) as {
      ok: boolean
    }
    assert.equal(gateJson.ok, true)
  } finally {
    if (prevRoot !== undefined) process.env.YQ_PROJECT_ROOT = prevRoot
    else delete process.env.YQ_PROJECT_ROOT
    rmSync(repo, { recursive: true, force: true })
  }
})

test('review_save_report 未覆盖 staged → 拒绝落盘', async () => {
  const repo = makeTempRepo()
  const prevRoot = process.env.YQ_PROJECT_ROOT
  process.env.YQ_PROJECT_ROOT = repo
  try {
    writeFileSync(join(repo, 'b.txt'), 'world\n')
    execSync('git add b.txt', { cwd: repo })
    const client = await makePair()
    const save = await client.callTool({
      name: 'review_save_report',
      arguments: { verdict: 'approved', summary: 'ok', reviewedFiles: ['a.txt'] },
    })
    // 覆盖校验失败：saveReview.js exit 1，外层 fmt ok=false（业务失败，非协议错误）
    assert.notEqual(save.isError, true)
    const outer = JSON.parse(String((save.content as Array<{ text: string }>)[0].text)) as {
      ok: boolean
      stdout: string
    }
    assert.equal(outer.ok, false)
    const parsed = JSON.parse(outer.stdout) as { ok: boolean; uncovered: string[] }
    assert.equal(parsed.ok, false)
    assert.deepEqual(parsed.uncovered, ['b.txt'])
  } finally {
    if (prevRoot !== undefined) process.env.YQ_PROJECT_ROOT = prevRoot
    else delete process.env.YQ_PROJECT_ROOT
    rmSync(repo, { recursive: true, force: true })
  }
})

test('check_gate 无报告 → no-report 且给出指引', async () => {
  const repo = makeTempRepo()
  const prevRoot = process.env.YQ_PROJECT_ROOT
  process.env.YQ_PROJECT_ROOT = repo
  try {
    const client = await makePair()
    const gate = await client.callTool({ name: 'review_check_gate', arguments: {} })
    // checkGate.js exit 1 → fmt ok:false，但作为工具调用本身完成（isError=false，结果在文本里）
    const parsed = JSON.parse(String((gate.content as Array<{ text: string }>)[0].text)) as {
      ok: boolean
      stdout: string
    }
    assert.equal(parsed.ok, false)
    const gateJson = JSON.parse(parsed.stdout) as { reviewGate: { reason: string } }
    assert.equal(gateJson.reviewGate.reason, 'no-report')
  } finally {
    if (prevRoot !== undefined) process.env.YQ_PROJECT_ROOT = prevRoot
    else delete process.env.YQ_PROJECT_ROOT
    rmSync(repo, { recursive: true, force: true })
  }
})

test('review 报告带 P0 未解决问题 → 门禁阻断', async () => {
  const repo = makeTempRepo()
  const prevRoot = process.env.YQ_PROJECT_ROOT
  process.env.YQ_PROJECT_ROOT = repo
  try {
    const client = await makePair()
    await client.callTool({
      name: 'review_save_report',
      arguments: {
        verdict: 'changes-requested',
        summary: '有阻断问题',
        reviewedFiles: ['a.txt'],
        issues: [{ severity: 'P0', file: 'a.txt', note: 'x', resolved: false }],
      },
    })
    const gate = await client.callTool({ name: 'review_check_gate', arguments: {} })
    const parsed = JSON.parse(String((gate.content as Array<{ text: string }>)[0].text)) as {
      ok: boolean
      stdout: string
    }
    const gateJson = JSON.parse(parsed.stdout) as { reviewGate: { reason: string } }
    assert.equal(gateJson.reviewGate.reason, 'blocking-issues')
  } finally {
    if (prevRoot !== undefined) process.env.YQ_PROJECT_ROOT = prevRoot
    else delete process.env.YQ_PROJECT_ROOT
    rmSync(repo, { recursive: true, force: true })
  }
})
