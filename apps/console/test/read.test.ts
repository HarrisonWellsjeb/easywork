import test from 'node:test'
import assert from 'node:assert/strict'
import { basename } from 'node:path'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildServer } from '../src/server'
import { createHubStore, attachmentDir, type HubStore } from '../src/store'
import { loadHubConfig, type HubConfig } from '../src/config'
import type { E2eReportDoc } from '../src/validate'

interface AppOpts {
  publicRead?: boolean
  corsOrigins?: string[]
  uploadToken?: string
}

const buildApp = (opts: AppOpts = {}) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'console-read-'))
  const config: HubConfig = {
    ...loadHubConfig({}),
    dataDir,
    uploadToken: opts.uploadToken ?? 'sec1',
    publicRead: opts.publicRead ?? false,
    corsOrigins: opts.corsOrigins ?? [],
  }
  const store = createHubStore(join(dataDir, 'console.db'))
  const app = buildServer(config, { store })
  return { app, store, dataDir }
}

const doc = (runId: string, over: Partial<E2eReportDoc> = {}): E2eReportDoc => ({
  version: 1,
  runId,
  origin: 'testplan',
  title: `run ${runId}`,
  runner: { kind: 'agent', name: 'claude-code' },
  engine: { type: 'agent-browser' },
  startedAt: '2026-12-29T12:00:00Z',
  finishedAt: '2026-12-29T12:02:00Z',
  durationMs: 120000,
  summary: { total: 2, passed: 1, failed: 1, broken: 0, skipped: 0 },
  results: [
    { caseId: 'case-a', title: '用例 A', status: 'passed' },
    {
      caseId: 'case-b',
      title: '用例 B',
      status: 'failed',
      attempts: 2,
      failure: {
        reason: '超卖',
        classification: { category: 'bug' },
        defect: { shortId: 'OYUZ-2058' },
      },
    },
  ],
  ...over,
})

/** 造两个 run：public（旧）+ internal（新），同含 case-a/case-b（case-b 状态不同 → flaky 信号）。 */
const seed = (store: HubStore): void => {
  store.upsertRun(
    doc('20261229-000001-pub1', {
      startedAt: '2026-12-29T00:00:00Z',
      finishedAt: '2026-12-29T00:01:00Z',
    }),
    'public',
  )
  store.upsertRun(
    doc('20261229-000002-int1', {
      startedAt: '2026-12-29T00:02:00Z',
      finishedAt: '2026-12-29T00:03:00Z',
      results: [
        {
          caseId: 'case-a',
          title: '用例 A',
          status: 'failed',
          failure: { reason: 'x', classification: { category: 'environment' } },
        },
        { caseId: 'case-b', title: '用例 B', status: 'passed' },
      ],
    }),
  )
}

const auth = { authorization: 'Bearer sec1' }

test('publicRead=false：匿名读 401，带 token 全量', async () => {
  const { app, store } = buildApp()
  seed(store)
  const anon = await app.inject({ method: 'GET', url: '/api/e2e/runs' })
  assert.equal(anon.statusCode, 401)
  const ok = await app.inject({ method: 'GET', url: '/api/e2e/runs', headers: auth })
  assert.equal(ok.statusCode, 200)
  assert.equal(ok.json().runs.length, 2)
  await app.close()
  store.close()
})

test('publicRead=true：匿名只见 public，token 全量', async () => {
  const { app, store } = buildApp({ publicRead: true })
  seed(store)
  const anon = await app.inject({ method: 'GET', url: '/api/e2e/runs' })
  assert.equal(anon.statusCode, 200)
  const runs = anon.json().runs
  assert.equal(runs.length, 1)
  assert.equal(runs[0].runId, '20261229-000001-pub1')
  assert.equal(runs[0].visibility, 'public')
  const all = await app.inject({ method: 'GET', url: '/api/e2e/runs?limit=1', headers: auth })
  assert.equal(all.json().runs.length, 1)
  assert.equal(all.json().runs[0].runId, '20261229-000002-int1') // 倒序取最新
  await app.close()
  store.close()
})

test('run 详情：匿名 internal 404、public 200（report 已解析），token 全量', async () => {
  const { app, store } = buildApp({ publicRead: true })
  seed(store)
  const hidden = await app.inject({ method: 'GET', url: '/api/e2e/runs/20261229-000002-int1' })
  assert.equal(hidden.statusCode, 404)
  const pub = await app.inject({ method: 'GET', url: '/api/e2e/runs/20261229-000001-pub1' })
  assert.equal(pub.statusCode, 200)
  const body = pub.json()
  assert.equal(body.run.runId, '20261229-000001-pub1')
  assert.equal(body.run.report.runId, '20261229-000001-pub1') // 字符串已解析成对象
  assert.deepEqual(body.attachments, [])
  const priv = await app.inject({
    method: 'GET',
    url: '/api/e2e/runs/20261229-000002-int1',
    headers: auth,
  })
  assert.equal(priv.statusCode, 200)
  await app.close()
  store.close()
})

test('case 跨 run 聚合：匿名过滤 internal 行，不存在 404', async () => {
  const { app, store } = buildApp({ publicRead: true })
  seed(store)
  const anon = await app.inject({ method: 'GET', url: '/api/e2e/cases/case-a' })
  const anonRuns = anon.json().runs
  assert.equal(anonRuns.length, 1)
  assert.equal(anonRuns[0].visibility, 'public')
  const all = await app.inject({ method: 'GET', url: '/api/e2e/cases/case-a', headers: auth })
  assert.equal(all.json().runs.length, 2)
  assert.equal(all.json().runs[0].runId, '20261229-000002-int1') // run 倒序
  const missing = await app.inject({ method: 'GET', url: '/api/e2e/cases/nope', headers: auth })
  assert.equal(missing.statusCode, 404)
  await app.close()
  store.close()
})

test('stats：flaky（跨 run 状态漂移 + attempts>1）与归因分布，匿名只见 public', async () => {
  const { app, store } = buildApp({ publicRead: true })
  seed(store)
  const anon = await app.inject({ method: 'GET', url: '/api/e2e/stats' })
  const anonStats = anon.json()
  assert.equal(anonStats.recentRuns.length, 1)
  // public run 内 case-b attempts=2 即 flaky 信号（单 run 可判）；internal run 的漂移不进匿名视图
  assert.equal(anonStats.flakyCases.length, 1)
  assert.equal(anonStats.flakyCases[0].caseId, 'case-b')
  assert.deepEqual(anonStats.flakyCases[0], {
    caseId: 'case-b',
    title: '用例 B',
    testplanUrl: '',
    testcaseUrl: '',
    runs: 1,
    failedRuns: 1,
    statuses: 1,
  })
  const all = await app.inject({ method: 'GET', url: '/api/e2e/stats', headers: auth })
  const stats = all.json()
  assert.equal(stats.recentRuns.length, 2)
  const caseB = stats.flakyCases.find((f: { caseId: string }) => f.caseId === 'case-b')
  assert.ok(caseB, 'case-b 两 run 状态漂移应进 flaky')
  assert.equal(caseB.statuses, 2)
  const categories = Object.fromEntries(
    stats.failureCategories.map((c: { category: string; count: number }) => [c.category, c.count]),
  )
  assert.equal(categories['bug'], 1) // public run 的 case-b
  assert.equal(categories['environment'], 1) // internal run 的 case-a
  await app.close()
  store.close()
})

test('/files：匿名 public 可读、internal 404、穿越 400、缺账目 404', async () => {
  const { app, store, dataDir } = buildApp({ publicRead: true })
  seed(store)
  store.recordAttachment('20261229-000001-pub1', 'attachments/a.png', 8, 'image/png')
  store.recordAttachment('20261229-000002-int1', 'attachments/s.png', 8, 'image/png')
  const pubDir = attachmentDir(dataDir, '20261229-000001-pub1')
  const intDir = attachmentDir(dataDir, '20261229-000002-int1')
  mkdirSync(join(pubDir, 'attachments'), { recursive: true })
  mkdirSync(join(intDir, 'attachments'), { recursive: true })
  writeFileSync(join(pubDir, 'attachments', 'a.png'), 'PNG-FILE')
  writeFileSync(join(intDir, 'attachments', 's.png'), 'SECRET')

  const anonPub = await app.inject({
    method: 'GET',
    url: '/files/20261229-000001-pub1/attachments/a.png',
  })
  assert.equal(anonPub.statusCode, 200)
  assert.equal(anonPub.body, 'PNG-FILE')
  assert.equal(anonPub.headers['content-type'], 'image/png')

  const anonInt = await app.inject({
    method: 'GET',
    url: '/files/20261229-000002-int1/attachments/s.png',
  })
  assert.equal(anonInt.statusCode, 404)

  const authedInt = await app.inject({
    method: 'GET',
    url: '/files/20261229-000002-int1/attachments/s.png',
    headers: auth,
  })
  assert.equal(authedInt.statusCode, 200)

  const traversal = await app.inject({
    method: 'GET',
    url: '/files/20261229-000001-pub1/attachments/../../console.db',
  })
  assert.equal(traversal.statusCode, 404) // rel 含 .. 不落账目 → 404（非 500 不泄漏）
  const noEntry = await app.inject({
    method: 'GET',
    url: '/files/20261229-000001-pub1/attachments/ghost.png',
  })
  assert.equal(noEntry.statusCode, 404)
  await app.close()
  store.close()
  assert.ok(existsSync(join(intDir, 'attachments', basename('s.png'))))
})

test('CORS：配置 origins 后预检与响应头生效', async () => {
  const { app, store } = buildApp({
    publicRead: true,
    corsOrigins: ['https://easywork.example.com'],
  })
  seed(store)
  const preflight = await app.inject({
    method: 'OPTIONS',
    url: '/api/e2e/runs',
    headers: { origin: 'https://easywork.example.com', 'access-control-request-method': 'GET' },
  })
  assert.equal(preflight.headers['access-control-allow-origin'], 'https://easywork.example.com')
  const other = await app.inject({
    method: 'GET',
    url: '/api/e2e/runs',
    headers: { origin: 'https://evil.example.com' },
  })
  assert.equal(other.headers['access-control-allow-origin'], undefined)
  await app.close()
  store.close()
})
