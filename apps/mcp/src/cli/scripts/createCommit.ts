#!/usr/bin/env node
// 根据传入的 subject/ticket/type 组装规范 commit-msg 并提交已暂存的改动。原子工具：ticket/type 显式传参。
// message 格式：首行 <emoji> <type>: <ticket> <subject>，body 与 footer（含 TB-LINK）可选，各段空行分隔。
// 提交前强制校验最新 review 报告（.yunqudev/reviews/，由 saveReview 落盘）：覆盖 staged、无未解决 P0/P1、前端项目 TDD 证据。
// 用法: node createCommit.js --subject <简述> --ticket <短编号> --type <dev|fix> [--body <详细>] [--footer <页脚>]... [--task-link <url>] [--dry-run]
import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { resolveProjectRoot, resolveReviewsDir } from '../utils/projectRoot'
import { readLatestReview, enforceReviewGate, enforceTddGate } from '../utils/reviewGate'
import { isFrontendProject } from '../utils/isFrontendProject'

/** taskLink 可选参数的最小形态。 */

/** TYPE_MAP 表项。 */
interface TypeMapping {
  emoji: string
  commitType: string
}

/**
 * 解析命令行参数。booleans 中的 key 视为布尔开关（不带值，出现即 true）；
 * arrays 中的 key 视为数组（可多次出现，累加成数组）。
 * @param argv 原始 argv
 * @param booleans 视为布尔开关的 key 集合
 * @param arrays 视为数组的 key 集合
 * @returns 解析后的标志
 */
const parseArgs = (
  argv: string[],
  booleans: string[] = [],
  arrays: string[] = [],
): Record<string, string | boolean | string[]> => {
  const args: Record<string, string | boolean | string[]> = {}
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i]!
    if (t!.startsWith('--')) {
      const key = t!.slice(2)
      if (booleans.includes(key)) {
        args[key] = true
      } else if (arrays.includes(key)) {
        const cur = args[key]
        const arr = Array.isArray(cur) ? (cur as string[]) : []
        arr.push(argv[i + 1]!)
        args[key] = arr
        i++
      } else {
        args[key] = argv[i + 1]!
        i++
      }
    }
  }
  return args
}

// 分支 type → emoji + commit-msg type
const TYPE_MAP: Record<'dev' | 'fix', TypeMapping> = {
  dev: { emoji: '✨', commitType: 'feature' },
  fix: { emoji: '🐛', commitType: 'fix' },
}

// 在用户项目根执行 git，输出继承到终端
const PROJECT_ROOT = resolveProjectRoot()
const git = (args: string[]): SpawnSyncReturns<Buffer> =>
  spawnSync('git', args, { stdio: 'inherit', cwd: PROJECT_ROOT })

const args = parseArgs(process.argv.slice(2), ['dry-run'], ['footer'])

// 1. 必填校验
if (!args['subject'] || !args['ticket'] || !args['type']) {
  console.error(
    '用法: node createCommit.js --subject <简述> --ticket <短编号> --type <dev|fix> [--body <详细描述>] [--footer <额外页脚>]... [--task-link <url>] [--dry-run]',
  )
  console.error(
    '示例: node createCommit.js --subject "产品授权页面优化" --ticket LTNQ-19978 --type dev --task-link "https://www.teambition.com/task/xxx"',
  )
  process.exit(1)
}

const dryRun = args['dry-run'] === true
const ticket = args['ticket'] as string
const mapping = TYPE_MAP[args['type'] as 'dev' | 'fix']
if (!mapping) {
  console.error(`未知的 --type：${args['type']}（仅支持 dev / fix）`)
  process.exit(1)
}

// 2. 合并 footer：外部传入的（--footer 可多次）+ TB-LINK（--task-link 提供）
const rawFooter = args['footer']
const footers: string[] = [...(Array.isArray(rawFooter) ? rawFooter.map(String) : [])]
if (typeof args['task-link'] === 'string' && args['task-link']) {
  footers.push(`TB-LINK: ${args['task-link']}`)
}
const footer = footers.join('\n')

// 3. 组装 commit-msg：首行 <emoji> <type>: <ticket> <subject>，body 与 footer 可选，各段间空行分隔
const subject = `${mapping.emoji} ${mapping.commitType}: ${ticket} ${args['subject']}`
const message = [subject, args['body'] ?? '', footer].filter(Boolean).join('\n\n')

console.error('=== commit-msg ===')
console.error(message)
console.error('==================')

if (dryRun) {
  console.error('（--dry-run，未执行 git 操作）')
  process.exit(0)
}

// 4. 校验已暂存改动（调用方负责 git add 选择性暂存本次任务相关文件，CLI 只提交已暂存内容、不 add）
const staged = spawnSync('git', ['diff', '--cached', '--name-only'], {
  encoding: 'utf8',
  cwd: PROJECT_ROOT,
}).stdout.trim()
if (!staged) {
  console.error('没有已暂存的改动：请在调用本 CLI 前用 git add 暂存本次任务相关文件')
  console.error('本 CLI 只提交已暂存内容，不执行 git add')
  process.exit(1)
}
console.error('=== 本次提交（已暂存）===')
console.error(staged)
console.error('===========================')

// 5a. CR 门禁：读最新 review 报告 → 三重校验
const latest = readLatestReview(resolveReviewsDir())
const gate = enforceReviewGate(latest, staged.split('\n').filter(Boolean))
if (!gate.ok) {
  console.error('=== CR 门禁：未通过 ===')
  if (gate.reason === 'no-report') {
    console.error('未找到 review 报告。请先对 `git diff --cached` 做 code review，')
    console.error('再用 review_save_report 落盘报告（reviewedFiles 需覆盖当前 staged 文件）。')
  } else if (gate.reason === 'uncovered-files') {
    console.error('最新 review 报告未覆盖以下 staged 文件，请重新 review 这些改动：')
    for (const f of gate.detail) console.error(`  ${f}`)
  } else {
    console.error('最新 review 报告含未解决的 P0/P1 问题，请修复后重新 review 再提交：')
    for (const x of gate.detail) console.error(`  ${x}`)
  }
  console.error('======================')
  process.exit(1)
}
console.error('=== CR 门禁：通过 ===')
if (latest) {
  const p0p1 = latest.issues.filter((i) => i.severity === 'P0' || i.severity === 'P1')
  console.error(
    `review 摘要：verdict=${latest.verdict}，问题数=${latest.issues.length}（P0/P1 已解决：${p0p1.filter((i) => i.resolved).length}/${p0p1.length}）`,
  )
}
console.error('======================')

// 5b. TDD 门禁：前端项目要求 review 报告含 TDD 证据/豁免
const isFrontend = isFrontendProject(PROJECT_ROOT)
const tddGate = enforceTddGate(latest, isFrontend)
if (!tddGate.ok) {
  console.error('=== TDD 门禁：未通过（前端项目） ===')
  console.error(tddGate.detail[0])
  console.error('请在重新 review 后带 tdd 参数调用 review_save_report：')
  console.error('  走了 TDD → { applied: true, evidence: "行为契约/测试文件/RED→GREEN 简述" }')
  console.error(
    '  未走 TDD → { applied: false, exemptReason: "no-test-infra|non-frontend|no-behavior-change|user-optout" }',
  )
  console.error('==================================')
  process.exit(1)
}
if (isFrontend && latest?.tdd) {
  console.error(
    latest.tdd.applied
      ? `=== TDD 门禁：通过（applied，evidence：${latest.tdd.evidence}） ===`
      : `=== TDD 门禁：通过（豁免：${latest.tdd.exemptReason}${latest.tdd.exemptNote ? `，${latest.tdd.exemptNote}` : ''}） ===`,
  )
}

// 6. git commit（只提交已暂存内容）
const run = (label: string, gitArgs: string[]): void => {
  const r = git(gitArgs)
  if (r.status !== 0) {
    console.error(`${label} 失败（git exit ${r.status}）`)
    process.exit(1)
  }
}
run('git commit', ['commit', '-m', message])

console.error('已提交')
