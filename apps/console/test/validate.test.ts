import test from 'node:test'
import assert from 'node:assert/strict'
import { validateE2eReport, parseVisibility } from '../src/validate'

/** schema v1 最小合法报告（单用例）。 */
const base = (): Record<string, unknown> => ({
  version: 1,
  runId: '20261228-143025-a1b2',
  origin: 'ad-hoc',
  title: '验证用 run',
  runner: { kind: 'agent', name: 'claude-code' },
  engine: { type: 'agent-browser' },
  env: { baseUrl: 'https://stg.example.com', gitBranch: 'main' },
  startedAt: '2026-12-28T14:30:25Z',
  finishedAt: '2026-12-28T14:32:37Z',
  durationMs: 132000,
  summary: { total: 2, passed: 1, failed: 1, broken: 0, skipped: 0 },
  results: [
    {
      caseId: 'c1',
      title: '用例一',
      status: 'passed',
      steps: [
        { index: 1, desc: '打开页面', actual: '正常', status: 'passed', evidence: ['a.png'] },
      ],
      verification: { method: 'dom' },
    },
    {
      caseId: 'c2',
      title: '用例二',
      status: 'failed',
      failure: {
        reason: '500',
        classification: { category: 'bug', reasoning: 'x' },
        defect: { tbTaskId: '67123', shortId: 'OYUZ-456', url: 'https://tb/task/67123' },
      },
    },
  ],
})

test('合法报告通过并返回定型 doc', () => {
  const check = validateE2eReport(base())
  assert.equal(check.ok, true)
  assert.deepEqual(check.errors, [])
  assert.equal(check.doc?.runId, '20261228-143025-a1b2')
  assert.equal(check.doc?.results[1]?.failure?.defect?.shortId, 'OYUZ-456')
})

test('缺核心字段逐条报错', () => {
  const doc = base()
  delete doc['version']
  delete doc['runner']
  delete doc['summary']
  const check = validateE2eReport(doc)
  assert.equal(check.ok, false)
  assert.match(check.errors.join('\n'), /version/)
  assert.match(check.errors.join('\n'), /runner\.kind/)
  assert.match(check.errors.join('\n'), /summary/)
})

test('runId 含路径字符拒绝', () => {
  for (const bad of ['../evil', 'a/b', '', 'x'.repeat(65)]) {
    const check = validateE2eReport({ ...base(), runId: bad })
    assert.equal(check.ok, false, `runId "${bad.slice(0, 12)}" 应拒绝`)
  }
})

test('非法时间与计数拒绝', () => {
  const check = validateE2eReport({
    ...base(),
    startedAt: '昨天下午',
    durationMs: '132000',
    summary: { total: 1, passed: 0.5, failed: 0, broken: 0, skipped: 0 },
  })
  assert.equal(check.ok, false)
  assert.match(check.errors.join('\n'), /startedAt/)
  assert.match(check.errors.join('\n'), /durationMs/)
  assert.match(check.errors.join('\n'), /summary\.passed/)
})

test('result 坏一条整份拒绝', () => {
  const doc = base()
  ;(doc['results'] as Array<Record<string, unknown>>)[0]!['status'] = 'ok'
  const check = validateE2eReport(doc)
  assert.equal(check.ok, false)
  assert.match(check.errors.join('\n'), /results\[0\]\.status/)
})

test('results 非数组拒绝', () => {
  const check = validateE2eReport({ ...base(), results: 'nope' })
  assert.equal(check.ok, false)
  assert.match(check.errors.join('\n'), /results/)
})

test('visibility 解析', () => {
  assert.equal(parseVisibility('public'), 'public')
  assert.equal(parseVisibility('internal'), 'internal')
  assert.equal(parseVisibility(''), undefined)
  assert.equal(parseVisibility(undefined), undefined)
  assert.equal(parseVisibility('Public'), 'invalid')
})
