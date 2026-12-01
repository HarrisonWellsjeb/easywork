#!/usr/bin/env node
// 落盘 code review 报告 + 校验 reviewedFiles 覆盖当前 staged。原子工具：报告落项目级 .yunqudev/reviews/。
// 用法: node saveReview.js --verdict <approved|changes-requested> --summary <s> --reviewed-file <f>... [--issue <json>]... [--tdd <json>]
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolveProjectRoot, resolveReviewsDir } from '../utils/projectRoot'
import type { ReviewReport, ReviewIssue, TddInfo } from '../utils/reviewGate'

/** 解析 argv：--key value / 可重复 --key 收为数组。 */
function parseArgs(
  argv: string[],
  arrays: string[] = [],
): { flags: Record<string, string | string[]>; positional: string[] } {
  const flags: Record<string, string | string[]> = {}
  const positional: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i]!
    if (t.startsWith('--')) {
      const key = t.slice(2)
      if (arrays.includes(key)) {
        const cur = flags[key]
        const arr = Array.isArray(cur) ? cur : []
        arr.push(argv[++i]!)
        flags[key] = arr
      } else {
        flags[key] = argv[++i]!
      }
    } else {
      positional.push(t)
    }
  }
  return { flags, positional }
}

const EXIT_ERR = 1

const { flags } = parseArgs(process.argv.slice(2), ['reviewed-file', 'issue'])

// 1. 必填校验
const verdict = flags.verdict as string | undefined
const summary = flags.summary as string | undefined
const reviewedFiles = Array.isArray(flags['reviewed-file']) ? flags['reviewed-file'] : []
const issueRaw = Array.isArray(flags.issue) ? flags.issue : []

if (!verdict || !summary) {
  console.error(
    '用法: saveReview.js --verdict <approved|changes-requested> --summary <s> --reviewed-file <f>... [--issue <json>]... [--tdd <json>]',
  )
  process.exit(EXIT_ERR)
}
if (verdict !== 'approved' && verdict !== 'changes-requested') {
  console.error(`verdict 必须为 approved 或 changes-requested，收到：${verdict}`)
  process.exit(EXIT_ERR)
}

// 2. 解析 issues
let issues: ReviewIssue[]
try {
  issues = issueRaw.map((s) => JSON.parse(s) as ReviewIssue)
} catch (err) {
  console.error(`--issue JSON 解析失败：${(err as Error).message}`)
  process.exit(EXIT_ERR)
}

// 2b. 解析并校验 tdd（结构非法 exit 1；缺失不拦，由 commit 门禁按前端项目判定拦截）
const TDD_EXEMPT_REASONS = ['no-test-infra', 'non-frontend', 'no-behavior-change', 'user-optout']
let tdd: TddInfo | undefined
if (flags.tdd !== undefined) {
  try {
    tdd = JSON.parse(String(flags.tdd)) as TddInfo
  } catch (err) {
    console.error(`--tdd JSON 解析失败：${(err as Error).message}`)
    process.exit(EXIT_ERR)
  }
  if (typeof tdd !== 'object' || tdd === null || typeof tdd.applied !== 'boolean') {
    console.error(
      '--tdd 结构非法：必须为 { applied: boolean, evidence?, exemptReason?, exemptNote? }',
    )
    process.exit(EXIT_ERR)
  }
  if (tdd.applied && !(tdd.evidence ?? '').trim()) {
    console.error(
      '--tdd 结构非法：applied=true 必须带非空 evidence（行为契约/测试文件/RED→GREEN 简述）',
    )
    process.exit(EXIT_ERR)
  }
  if (!tdd.applied) {
    if (!tdd.exemptReason || !TDD_EXEMPT_REASONS.includes(tdd.exemptReason)) {
      console.error(
        `--tdd 结构非法：applied=false 必须带 exemptReason（${TDD_EXEMPT_REASONS.join('/')}）`,
      )
      process.exit(EXIT_ERR)
    }
  }
}

// 3. 读当前 staged（在用户项目根执行 git，而非本进程 cwd）
const staged = spawnSync('git', ['diff', '--cached', '--name-only'], {
  encoding: 'utf8',
  cwd: resolveProjectRoot(),
})
  .stdout.trim()
  .split('\n')
  .filter(Boolean)

// 4. 校验覆盖
const covered = new Set(reviewedFiles)
const uncovered = staged.filter((f) => !covered.has(f))
if (uncovered.length > 0) {
  console.error('[saveReview] reviewedFiles 未覆盖以下 staged 文件，请重新 review：')
  for (const f of uncovered) console.error(`  ${f}`)
  process.stdout.write(JSON.stringify({ ok: false, uncovered }))
  process.exit(EXIT_ERR)
}

// 5. 落盘（项目级 .yunqudev/reviews/）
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
process.stdout.write(JSON.stringify({ ok: true, path: outPath, uncovered: [] }))
