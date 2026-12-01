import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  enforceReviewGate,
  enforceTddGate,
  readLatestReview,
  type ReviewReport,
} from './reviewGate'
import { reviewsDir, ensureReviewsDir } from './taskMeta'

/** 构造一份 review 报告的辅助函数。 */
function report(over: Partial<ReviewReport> = {}): ReviewReport {
  return {
    reviewedFiles: ['src/a.ts'],
    verdict: 'approved',
    issues: [],
    summary: 'ok',
    createdAt: '2026-08-06T10:00:00.000Z',
    ...over,
  }
}

test('无报告 → no-report', () => {
  const r = enforceReviewGate(null, ['src/a.ts'])
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.reason, 'no-report')
})

test('报告未覆盖 staged 文件 → uncovered-files', () => {
  const r = enforceReviewGate(report({ reviewedFiles: ['src/a.ts'] }), ['src/a.ts', 'src/b.ts'])
  assert.equal(r.ok, false)
  if (!r.ok) {
    assert.equal(r.reason, 'uncovered-files')
    assert.deepEqual(r.detail, ['src/b.ts'])
  }
})

test('含未决 P0/P1 → blocking-issues', () => {
  const r = enforceReviewGate(
    report({
      reviewedFiles: ['src/a.ts'],
      issues: [{ severity: 'P0', file: 'src/a.ts', note: 'x', resolved: false }],
    }),
    ['src/a.ts'],
  )
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.reason, 'blocking-issues')
})

test('approved 且无未决 P0/P1 → ok', () => {
  const r = enforceReviewGate(report({ reviewedFiles: ['src/a.ts', 'src/b.ts'] }), ['src/a.ts'])
  assert.equal(r.ok, true)
})

test('TDD 门禁：非前端项目 → 放行（无 tdd 字段也不拦）', () => {
  const r = enforceTddGate(report(), false)
  assert.equal(r.ok, true)
})

test('TDD 门禁：前端项目无 tdd 字段 → no-tdd', () => {
  const r = enforceTddGate(report(), true)
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.reason, 'no-tdd')
})

test('TDD 门禁：报告为 null → no-tdd', () => {
  const r = enforceTddGate(null, true)
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.reason, 'no-tdd')
})

test('TDD 门禁：applied=true 缺 evidence → tdd-no-evidence', () => {
  const r = enforceTddGate(report({ tdd: { applied: true } }), true)
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.reason, 'tdd-no-evidence')
  const blank = enforceTddGate(report({ tdd: { applied: true, evidence: '   ' } }), true)
  assert.equal(blank.ok, false)
})

test('TDD 门禁：applied=false 缺 exemptReason → tdd-no-exempt-reason', () => {
  const r = enforceTddGate(report({ tdd: { applied: false } }), true)
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.reason, 'tdd-no-exempt-reason')
})

test('TDD 门禁：applied=true 带 evidence → ok', () => {
  const r = enforceTddGate(
    report({ tdd: { applied: true, evidence: 'Login.test.tsx：登录成功跳转 RED→GREEN' } }),
    true,
  )
  assert.equal(r.ok, true)
})

test('TDD 门禁：applied=false 带 exemptReason → ok', () => {
  const r = enforceTddGate(
    report({ tdd: { applied: false, exemptReason: 'no-test-infra', exemptNote: '项目无 vitest' } }),
    true,
  )
  assert.equal(r.ok, true)
})

test('readLatestReview：无 review 文件 → null', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rev-'))
  assert.equal(readLatestReview(dir), null)
  rmSync(dir, { recursive: true })
})

test('readLatestReview：取 timestamp 最大者', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rev-'))
  writeFileSync(
    join(dir, 'review-2026-08-06T09-00-00-000Z.json'),
    JSON.stringify({ ...report(), createdAt: '2026-08-06T09:00:00.000Z' }),
  )
  writeFileSync(
    join(dir, 'review-2026-08-06T10-00-00-000Z.json'),
    JSON.stringify({ ...report(), createdAt: '2026-08-06T10:00:00.000Z' }),
  )
  const latest = readLatestReview(dir)
  assert.ok(latest)
  assert.equal(latest!.createdAt, '2026-08-06T10:00:00.000Z')
  rmSync(dir, { recursive: true })
})

test('readLatestReview：损坏文件跳过，不影响其余', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rev-'))
  writeFileSync(join(dir, 'review-bad.json'), '{not json')
  writeFileSync(
    join(dir, 'review-2026-08-06T10-00-00-000Z.json'),
    JSON.stringify({ ...report(), createdAt: '2026-08-06T10:00:00.000Z' }),
  )
  const latest = readLatestReview(dir)
  assert.ok(latest)
  rmSync(dir, { recursive: true })
})

test('reviewsDir 返回 .meta/reviews', () => {
  assert.equal(reviewsDir('/tmp/x'), '/tmp/x/.meta/reviews')
})

test('ensureReviewsDir 创建并返回 .meta/reviews', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rev-'))
  const reviews = ensureReviewsDir(dir)
  assert.equal(reviews, join(dir, '.meta', 'reviews'))
  assert.equal(existsSync(reviews), true)
  rmSync(dir, { recursive: true })
})
