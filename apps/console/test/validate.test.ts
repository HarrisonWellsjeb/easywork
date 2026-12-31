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
      video: { path: 'attachments/rec.webm' },
    },
    {
      caseId: 'c2',
      title: '用例二',
      status: 'failed',
      video: { path: 'attachments/rec.webm', startMs: 18000 },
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

test('视频必要：agent 执行缺 video.path 逐条拒绝', () => {
  const doc = base()
  const results = doc['results'] as Array<Record<string, unknown>>
  doc['results'] = results.map((r) => ({ ...r, video: undefined }))
  const check = validateE2eReport(doc)
  assert.equal(check.ok, false)
  const errs = check.errors.join('\n')
  assert.match(errs, /results\[0\]\.video\.path 必填/)
  assert.match(errs, /results\[1\]\.video\.path 必填/)
})

test('视频必要：skipped 与人工执行免视频', () => {
  const doc = base()
  const results = doc['results'] as Array<Record<string, unknown>>
  doc['results'] = [
    { ...results[0], status: 'skipped', video: undefined },
    { ...results[1], video: undefined },
  ]
  doc['runner'] = { kind: 'human' }
  doc['summary'] = { total: 2, passed: 0, failed: 1, broken: 0, skipped: 1 }
  const check = validateE2eReport(doc)
  assert.equal(check.ok, true)
})

test('annotations：合法圈选通过，坐标越界/非数组拒绝', () => {
  const doc = base()
  const results = doc['results'] as Array<Record<string, unknown>>
  doc['results'] = [
    results[0],
    {
      ...results[1],
      attachments: [
        {
          name: '失败截图',
          path: 'attachments/oversell.png',
          type: 'image/png',
          annotations: [{ x: 0.58, y: 0.32, w: 0.34, h: 0.1, label: '库存显示 -1' }],
        },
      ],
    },
  ]
  assert.equal(validateE2eReport(doc).ok, true)

  const outOfRange = base()
  ;(outOfRange['results'] as Array<Record<string, unknown>>)[1]!['attachments'] = [
    { path: 'a.png', annotations: [{ x: 1.2, y: 0, w: 0.1, h: 0.1 }] },
  ]
  const bad = validateE2eReport(outOfRange)
  assert.equal(bad.ok, false)
  assert.match(bad.errors.join('\n'), /x\/y\/w\/h 必须是 0~1 数字/)

  const notArray = base()
  ;(notArray['results'] as Array<Record<string, unknown>>)[1]!['attachments'] = [
    { path: 'a.png', annotations: 'nope' },
  ]
  const bad2 = validateE2eReport(notArray)
  assert.equal(bad2.ok, false)
  assert.match(bad2.errors.join('\n'), /annotations 必须是数组/)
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
