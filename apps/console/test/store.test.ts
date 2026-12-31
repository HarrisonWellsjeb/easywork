import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createHubStore, type HubStore } from '../src/store'
import type { E2eReportDoc } from '../src/validate'

const tmpDb = (): { store: HubStore } => {
  const dir = mkdtempSync(join(tmpdir(), 'console-db-'))
  return { store: createHubStore(join(dir, 'console.db')) }
}

const doc = (runId: string, overrides: Partial<E2eReportDoc> = {}): E2eReportDoc => ({
  version: 1,
  runId,
  origin: 'testplan',
  title: `run ${runId}`,
  runner: { kind: 'agent', name: 'claude-code' },
  engine: { type: 'agent-browser' },
  env: { baseUrl: 'https://stg.example.com', gitBranch: 'release-6.1.0', gitCommit: 'a1b2c3' },
  startedAt: '2026-12-28T14:30:25Z',
  finishedAt: '2026-12-28T14:32:37Z',
  durationMs: 132000,
  summary: { total: 2, passed: 1, failed: 1, broken: 0, skipped: 0 },
  results: [
    { caseId: 'case-a', title: '结账-优惠券', status: 'passed', durationMs: 42000, attempts: 1 },
    {
      caseId: 'case-b',
      title: '结账-超卖',
      status: 'failed',
      durationMs: 60000,
      failure: {
        reason: '库存校验缺失',
        classification: { category: 'bug' },
        defect: { tbTaskId: '67123', shortId: 'OYUZ-456', url: 'https://tb/task/67123' },
      },
      verification: { method: 'dom' },
    },
  ],
  ...overrides,
})

test('testplanUrl：TB 跳转统一构造——url 缺省由 projectId+testplanId 推导（listRuns/flakyCases 同源）', () => {
  const { store } = tmpDb()
  store.upsertRun(
    doc('20261228-143025-eeee', {
      testplan: {
        projectId: '6a4dc311389ccdef3cc7baac',
        testplanId: '6b2ba50e05e01d4e9f1b42a4',
        name: '12月回归',
      },
      summary: { total: 1, passed: 1, failed: 0, broken: 0, skipped: 0 },
      results: [
        { caseId: '6b2ba5cf05e01d4e9f1b4373', title: '结账-优惠券', status: 'passed', attempts: 2 },
      ],
    }),
  )
  const expected =
    'https://www.teambition.com/project/6a4dc311389ccdef3cc7baac/testplan/6b2ba50e05e01d4e9f1b42a4'
  const caseExpected = `${expected}/group/all/testcase/6b2ba5cf05e01d4e9f1b4373`
  assert.equal(store.listRuns()[0]!.testplanUrl, expected)
  const flaky = store.flakyCases()[0]!
  assert.equal(flaky.testplanUrl, expected)
  assert.equal(flaky.testcaseUrl, caseExpected)
  assert.equal(flaky.title, '结账-优惠券')
  // 用例聚合行与单次执行序列同样深链到用例 Modal
  assert.equal(store.listCases()[0]!.testcaseUrl, caseExpected)
  assert.equal(store.listCaseRuns('6b2ba5cf05e01d4e9f1b4373')[0]!.testcaseUrl, caseExpected)
  store.close()
})

test('testplanUrl：projectId 为短编号（非 ObjectId）不构造，避免死链', () => {
  const { store } = tmpDb()
  store.upsertRun(
    doc('20261228-143025-ffff', {
      testplan: { projectId: 'OYUZ', testplanId: '6b2ba50e05e01d4e9f1b42a4', name: '12月回归' },
      summary: { total: 1, passed: 1, failed: 0, broken: 0, skipped: 0 },
      results: [{ caseId: 'case-a', title: '结账-优惠券', status: 'passed', attempts: 2 }],
    }),
  )
  assert.equal(store.listRuns()[0]!.testplanUrl, '')
  assert.equal(store.flakyCases()[0]!.testplanUrl, '')
  assert.equal(store.flakyCases()[0]!.testcaseUrl, '')
  store.close()
})

test('首次入库 created，字段落库', () => {
  const { store } = tmpDb()
  const r = store.upsertRun(doc('20261228-143025-aaaa'))
  assert.equal(r.created, true)
  assert.equal(r.results, 2)

  const run = store.getRun('20261228-143025-aaaa')
  assert.ok(run)
  assert.equal(run.origin, 'testplan')
  assert.equal(run.engine, 'agent-browser')
  assert.equal(run.gitBranch, 'release-6.1.0')
  assert.equal(run.visibility, 'internal')
  assert.match(run.report, /OYUZ-456/) // 原 report 全文可回放
  assert.equal(run.updatedAt, '')
  store.close()
})

test('重复上报 upsert：计数不翻倍、保留首次 uploaded_at、更新 updated_at', () => {
  const { store } = tmpDb()
  store.upsertRun(doc('20261228-143025-bbbb'))
  const first = store.getRun('20261228-143025-bbbb')!

  const r2 = store.upsertRun(doc('20261228-143025-bbbb', { title: '修正后的标题' }))
  assert.equal(r2.created, false)
  assert.equal(r2.results, 2)

  const second = store.getRun('20261228-143025-bbbb')!
  assert.equal(second.title, '修正后的标题')
  assert.equal(second.uploadedAt, first.uploadedAt)
  assert.notEqual(second.updatedAt, '')
  store.close()
})

test('visibility：显式传参覆盖，缺省保留原值', () => {
  const { store } = tmpDb()
  store.upsertRun(doc('20261228-143025-cccc'), 'public')
  assert.equal(store.getRun('20261228-143025-cccc')?.visibility, 'public')

  store.upsertRun(doc('20261228-143025-cccc'))
  assert.equal(store.getRun('20261228-143025-cccc')?.visibility, 'public')

  store.upsertRun(doc('20261228-143025-cccc'), 'internal')
  assert.equal(store.getRun('20261228-143025-cccc')?.visibility, 'internal')
  store.close()
})

test('listRuns 按 started_at 倒序 + origin/visibility 过滤 + limit', () => {
  const { store } = tmpDb()
  store.upsertRun(doc('20261228-000001-aaaa', { startedAt: '2026-12-28T00:00:01Z' }))
  store.upsertRun(
    doc('20261228-000002-bbbb', { startedAt: '2026-12-28T00:00:02Z', origin: 'ad-hoc' }),
  )
  store.upsertRun(doc('20261228-000003-cccc', { startedAt: '2026-12-28T00:00:03Z' }), 'public')

  assert.equal(store.listRuns().length, 3)
  assert.equal(store.listRuns()[0]?.runId, '20261228-000003-cccc')
  assert.equal(store.listRuns({ origin: 'ad-hoc' })[0]?.runId, '20261228-000002-bbbb')
  assert.equal(store.listRuns({ visibility: 'public' }).length, 1)
  assert.equal(store.listRuns({ limit: 2 }).length, 2)
  store.close()
})

test('uploader：显式覆盖 / 缺省保留 / null 清空 / 旧数据无 avatarUrl 兼容', () => {
  const { store } = tmpDb()
  store.upsertRun(doc('20261229-143025-jjjj'), 'internal', {
    unionId: 'u1',
    nick: 'wells',
    avatarUrl: 'https://a.example/w.png',
  })
  assert.deepEqual(store.getRun('20261229-143025-jjjj')?.uploader, {
    unionId: 'u1',
    nick: 'wells',
    avatarUrl: 'https://a.example/w.png',
  })

  store.upsertRun(doc('20261229-143025-jjjj'))
  assert.deepEqual(store.getRun('20261229-143025-jjjj')?.uploader, {
    unionId: 'u1',
    nick: 'wells',
    avatarUrl: 'https://a.example/w.png',
  })

  store.upsertRun(doc('20261229-143025-jjjj'), 'internal', null)
  assert.equal(store.getRun('20261229-143025-jjjj')?.uploader, null)
  store.close()
})

test('uploader 旧数据（无 avatarUrl 字段）解析兼容', () => {
  const dir = mkdtempSync(join(tmpdir(), 'console-db-'))
  const dbFile = join(dir, 'console.db')
  const store = createHubStore(dbFile)
  store.upsertRun(doc('20261229-143025-kkkk'), 'internal', {
    unionId: 'u2',
    nick: 'old',
    avatarUrl: '',
  })
  store.close()
  // 模拟存量库：绕过应用层直接把 uploader 改写为旧格式 JSON（无 avatarUrl 字段）
  const raw = new DatabaseSync(dbFile)
  raw
    .prepare(`UPDATE runs SET uploader = ? WHERE run_id = ?`)
    .run('{"unionId":"u2","nick":"old"}', '20261229-143025-kkkk')
  raw.close()

  const reopened = createHubStore(dbFile)
  assert.deepEqual(reopened.getRun('20261229-143025-kkkk')?.uploader, {
    unionId: 'u2',
    nick: 'old',
    avatarUrl: '',
  })
  reopened.close()
})

test('附件账目幂等（同路径覆盖）', () => {
  const { store } = tmpDb()
  store.recordAttachment('20261228-143025-dddd', 'attachments/a.png', 100, 'image/png')
  store.recordAttachment('20261228-143025-dddd', 'attachments/a.png', 200, 'image/png')
  store.recordAttachment('20261228-143025-dddd', 'attachments/b.webm', 1000, 'video/webm')

  const rows = store.listAttachments('20261228-143025-dddd')
  assert.equal(rows.length, 2)
  assert.deepEqual(
    rows.map((r) => [r.path, r.size]),
    [
      ['attachments/a.png', 200],
      ['attachments/b.webm', 1000],
    ],
  )
  store.close()
})
