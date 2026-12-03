#!/usr/bin/env node
/**
 * saveReview — 落盘 code review 报告 + 校验 reviewedFiles 覆盖当前 staged。
 *
 * 核心函数 saveReviewReport 可被 MCP 域工具直接 import 调用；文件底部保留 CLI
 * 调试入口。报告落项目级 `.yunqudev/reviews/`。git 操作固定在用户项目根执行。
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolveProjectRoot, resolveReviewsDir } from '../utils/projectRoot'
import type { ReviewReport, ReviewIssue, TddInfo } from '../utils/reviewGate'

/** saveReviewReport 的输入参数。 */
export interface SaveReviewInput {
  /** review 结论：approved 通过 / changes-requested 需改。 */
  verdict: 'approved' | 'changes-requested'
  /** review 摘要。 */
  summary: string
  /** 已 review 的文件列表，需覆盖当前 staged。 */
  reviewedFiles: string[]
  /** 发现的问题列表（可选）。 */
  issues?: ReviewIssue[]
  /** TDD 证据/豁免说明（可选，前端项目 commit 门禁要求）。 */
  tdd?: TddInfo
}

/** saveReviewReport 的返回值。 */
export interface SaveReviewResult {
  /** 是否落盘成功。 */
  ok: boolean
  /** 报告文件绝对路径（ok=true 时存在）。 */
  path?: string
  /** reviewedFiles 未覆盖的 staged 文件（ok=false 时存在）。 */
  uncovered?: string[]
}

/** TDD 豁免原因合法值集合。 */
const TDD_EXEMPT_REASONS = ['no-test-infra', 'non-frontend', 'no-behavior-change', 'user-optout']

/**
 * 校验 tdd 结构：applied 必须为 boolean；applied=true 必须带非空 evidence；
 * applied=false 必须带合法 exemptReason。非法直接 throw。
 * @param tdd 待校验的 tdd 对象
 */
function validateTdd(tdd: TddInfo): void {
  if (typeof tdd !== 'object' || tdd === null || typeof tdd.applied !== 'boolean') {
    throw new Error(
      'tdd 结构非法：必须为 { applied: boolean, evidence?, exemptReason?, exemptNote? }',
    )
  }
  if (tdd.applied && !(tdd.evidence ?? '').trim()) {
    throw new Error(
      'tdd 结构非法：applied=true 必须带非空 evidence（行为契约/测试文件/RED→GREEN 简述）',
    )
  }
  if (!tdd.applied) {
    if (!tdd.exemptReason || !TDD_EXEMPT_REASONS.includes(tdd.exemptReason)) {
      throw new Error(
        `tdd 结构非法：applied=false 必须带 exemptReason（${TDD_EXEMPT_REASONS.join('/')}）`,
      )
    }
  }
}

/**
 * 落盘 code review 报告并校验 reviewedFiles 是否覆盖当前 staged。
 *
 * 「reviewedFiles 未覆盖 staged」属于业务失败：返回 { ok: false, uncovered }，不 throw。
 * 其余参数校验失败 throw（中文错误信息）。成功返回 { ok: true, path }。
 * @param input 报告输入（verdict/summary/reviewedFiles 必填，issues/tdd 可选）
 * @returns 落盘结果
 */
export async function saveReviewReport(input: SaveReviewInput): Promise<SaveReviewResult> {
  const { verdict, summary, reviewedFiles } = input
  if (!verdict || !summary) {
    throw new Error('参数校验失败：verdict 与 summary 必填')
  }
  if (verdict !== 'approved' && verdict !== 'changes-requested') {
    throw new Error(`参数校验失败：verdict 必须为 approved 或 changes-requested，收到：${verdict}`)
  }
  if (!Array.isArray(reviewedFiles) || reviewedFiles.length === 0) {
    throw new Error('参数校验失败：reviewedFiles 必须为非空字符串数组')
  }
  const issues = input.issues ?? []
  if (input.tdd !== undefined) {
    validateTdd(input.tdd)
  }
  const tdd: TddInfo | undefined = input.tdd

  // 读当前 staged（在用户项目根执行 git，而非本进程 cwd）
  const staged = spawnSync('git', ['diff', '--cached', '--name-only'], {
    encoding: 'utf8',
    cwd: resolveProjectRoot(),
  })
    .stdout.trim()
    .split('\n')
    .filter(Boolean)

  // 校验覆盖：未覆盖属业务失败，返回结果不 throw
  const covered = new Set(reviewedFiles)
  const uncovered = staged.filter((f) => !covered.has(f))
  if (uncovered.length > 0) {
    console.error('[saveReview] reviewedFiles 未覆盖以下 staged 文件，请重新 review：')
    for (const f of uncovered) console.error(`  ${f}`)
    return { ok: false, uncovered }
  }

  // 落盘（项目级 .yunqudev/reviews/）
  const reviewsDir = resolveReviewsDir()
  mkdirSync(reviewsDir, { recursive: true })
  const ts = new Date().toISOString().replace(/[^0-9a-z]/gi, '-')
  const report: ReviewReport = {
    reviewedFiles,
    verdict,
    issues,
    summary,
    createdAt: new Date().toISOString(),
    ...(tdd !== undefined ? { tdd } : {}),
  }
  const outPath = join(reviewsDir, `review-${ts}.json`)
  writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')

  console.error(`[saveReview] 已落盘 ${outPath}`)
  return { ok: true, path: outPath }
}
