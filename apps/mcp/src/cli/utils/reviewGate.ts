/**
 * reviewGate — code review 门禁纯函数。
 *
 * 校验一份 review 报告是否满足 commit 前置条件：
 * 1. 报告存在（非 null）
 * 2. reviewedFiles 覆盖所有 staged 文件
 * 3. 无未解决的 P0/P1 问题
 *
 * 不碰 git/fs，纯函数，路径/staged 由调用方传入，便于测试。
 */

import { readdirSync, readFileSync } from 'node:fs'

/** review 问题项。severity 约定 P0（阻断）/P1（重要）/P2/P3。 */
export interface ReviewIssue {
  severity: string
  file: string
  line?: number
  note: string
  resolved: boolean
}

/** review 报告（落盘 review-<ts>.json 的结构）。 */
export interface ReviewReport {
  reviewedFiles: string[]
  verdict: 'approved' | 'changes-requested'
  issues: ReviewIssue[]
  summary: string
  createdAt: string
  /** TDD 证据/豁免（前端项目 commit 门禁要求）。 */
  tdd?: TddInfo
}

/** TDD 证据或豁免说明（前端项目 commit 前必填）。 */
export interface TddInfo {
  /** 是否走了 TDD（RED→GREEN 证据或已有测试通过）。 */
  applied: boolean
  /** applied=true 时必填：行为契约/测试文件/RED→GREEN 简述。 */
  evidence?: string
  /** applied=false 时必填的豁免原因。 */
  exemptReason?: 'no-test-infra' | 'non-frontend' | 'no-behavior-change' | 'user-optout'
  /** 豁免补充说明。 */
  exemptNote?: string
}

/** 门禁校验结果。ok=true 放行；ok=false 附 reason + detail。 */
export type GateResult =
  | { ok: true }
  | {
      ok: false
      reason: 'no-report' | 'uncovered-files' | 'blocking-issues'
      detail: string[]
    }

/** 阻断级 severity 集合。 */
const BLOCKING = new Set(['P0', 'P1'])

/**
 * 校验报告是否满足 commit 前置。
 * @param report 最新 review 报告（null=无报告）
 * @param staged 当前 `git diff --cached --name-only` 的文件列表
 */
export function enforceReviewGate(report: ReviewReport | null, staged: string[]): GateResult {
  if (!report) {
    return { ok: false, reason: 'no-report', detail: [] }
  }
  const reviewedFiles = report.reviewedFiles ?? []
  const issues = report.issues ?? []
  const covered = new Set(reviewedFiles)
  const uncovered = staged.filter((f) => !covered.has(f))
  if (uncovered.length > 0) {
    return { ok: false, reason: 'uncovered-files', detail: uncovered }
  }
  const blocking = issues.filter((i) => BLOCKING.has(i.severity) && !i.resolved)
  if (blocking.length > 0) {
    return {
      ok: false,
      reason: 'blocking-issues',
      detail: blocking.map(
        (i) => `[${i.severity}] ${i.file}${i.line ? `:${i.line}` : ''} ${i.note}`,
      ),
    }
  }
  return { ok: true }
}

/**
 * TDD 门禁校验结果。ok=true 放行；ok=false 附 reason。
 */
export type TddGateResult =
  | { ok: true }
  | { ok: false; reason: 'no-tdd' | 'tdd-no-evidence' | 'tdd-no-exempt-reason'; detail: string[] }

/**
 * 校验报告是否满足前端项目 TDD 前置。
 *
 * 规则：非前端项目放行（与全局指令注入条件一致）；前端项目要求报告含 tdd 字段，
 * applied=true 必须带 evidence，applied=false 必须带 exemptReason。豁免原因不做
 * 文件类型硬校验（monorepo 混合场景靠 AI 填理由 + 报告留痕审计）。
 * @param report 最新 review 报告（null=无报告，视为缺 tdd）
 * @param isFrontend 是否前端项目
 */
export function enforceTddGate(report: ReviewReport | null, isFrontend: boolean): TddGateResult {
  if (!isFrontend) return { ok: true }
  const tdd = report?.tdd
  if (!tdd) {
    return {
      ok: false,
      reason: 'no-tdd',
      detail: ['review 报告缺少 tdd 字段（前端项目必填）'],
    }
  }
  if (tdd.applied && !(tdd.evidence ?? '').trim()) {
    return {
      ok: false,
      reason: 'tdd-no-evidence',
      detail: ['tdd.applied=true 但缺 evidence（行为契约/测试文件/RED→GREEN 简述）'],
    }
  }
  if (!tdd.applied && !tdd.exemptReason) {
    return {
      ok: false,
      reason: 'tdd-no-exempt-reason',
      detail: [
        'tdd.applied=false 但缺 exemptReason（no-test-infra/non-frontend/no-behavior-change/user-optout）',
      ],
    }
  }
  return { ok: true }
}

/**
 * 从 reviews 目录读取 timestamp 最大的一份报告。
 *
 * 文件名约定 `review-<ISO时间戳，非字母数字替换为->.json`，按文件名（含时间戳）字典序
 * 取最大者。损坏文件跳过、不影响其余。
 * @param reviewsDir reviews 目录绝对路径
 * @returns 最新报告；目录不存在或无有效报告返回 null
 */
export function readLatestReview(reviewsDir: string): ReviewReport | null {
  let entries: string[]
  try {
    entries = readdirSync(reviewsDir)
  } catch {
    return null
  }
  const reviewFiles = entries.filter((f) => f.startsWith('review-') && f.endsWith('.json'))
  if (reviewFiles.length === 0) return null
  reviewFiles.sort()
  for (let i = reviewFiles.length - 1; i >= 0; i--) {
    const parsed = parseReport(`${reviewsDir}/${reviewFiles[i]}`)
    if (parsed) return parsed
  }
  return null
}

/**
 * 安全解析一份 review 报告 JSON；损坏返回 null。
 * @param filePath 报告文件绝对路径
 */
function parseReport(filePath: string): ReviewReport | null {
  try {
    return JSON.parse(readFileSync(filePath, 'utf8')) as ReviewReport
  } catch {
    return null
  }
}
