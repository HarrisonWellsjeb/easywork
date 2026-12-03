#!/usr/bin/env node
/**
 * createCommit — 根据传入的 subject/ticket/type 组装规范 commit-msg 并提交已暂存的改动。
 *
 * 核心函数 createCommit 可被 MCP 域工具直接 import 调用；文件底部保留 CLI 调试入口。
 * message 格式：首行 <emoji> <type>: <ticket> <subject>，body 与 footer（含 TB-LINK）
 * 可选，各段空行分隔。提交前强制校验最新 review 报告（.yunqudev/reviews/）：
 * 覆盖 staged、无未解决 P0/P1、前端项目 TDD 证据。git 操作固定在用户项目根执行。
 */
import { spawnSync } from 'node:child_process'
import { resolveProjectRoot, resolveReviewsDir } from '../utils/projectRoot'
import { readLatestReview, enforceReviewGate, enforceTddGate } from '../utils/reviewGate'
import { isFrontendProject } from '../utils/isFrontendProject'

/** createCommit 的输入参数。 */
export interface CreateCommitInput {
  /** 提交主题简述。 */
  subject: string
  /** 关联工单短编号（如 LTNQ-19978）。 */
  ticket: string
  /** 提交类型：dev 新功能 / fix 缺陷修复。 */
  type: 'dev' | 'fix'
  /** 详细描述（可选）。 */
  body?: string
  /** 额外页脚行（可选，可多条）。 */
  footers?: string[]
  /** Teambition 任务链接（可选，自动转成 TB-LINK 页脚）。 */
  taskLink?: string
  /** 只组装 message 不执行 git 操作（可选）。 */
  dryRun?: boolean
}

/** createCommit 的返回值。 */
export interface CreateCommitResult {
  /** 组装出的完整 commit message。 */
  message: string
  /** 是否已实际执行 git commit（dryRun 时为 false）。 */
  committed: boolean
}

/** TYPE_MAP 表项。 */
interface TypeMapping {
  emoji: string
  commitType: string
}

/** 分支 type → emoji + commit-msg type。 */
const TYPE_MAP: Record<'dev' | 'fix', TypeMapping> = {
  dev: { emoji: '✨', commitType: 'feature' },
  fix: { emoji: '🐛', commitType: 'fix' },
}

/**
 * 组装规范 commit-msg 并（校验门禁通过后）提交已暂存改动。
 *
 * 门禁失败、无 staged、git commit 失败一律 throw（中文错误信息，含给 agent 的指引文案）。
 * dryRun=true 只返回组装出的 message，不执行任何 git 操作。
 * @param input 提交参数（subject/ticket/type 必填，其余可选）
 * @returns message 与 committed 标记
 */
export async function createCommit(input: CreateCommitInput): Promise<CreateCommitResult> {
  const { subject, ticket, type } = input
  if (!subject || !ticket || !type) {
    throw new Error('参数校验失败：subject、ticket、type 必填')
  }
  const mapping = TYPE_MAP[type]
  if (!mapping) {
    throw new Error(`参数校验失败：未知的 type：${type}（仅支持 dev / fix）`)
  }

  // 1. 合并 footer：外部传入的 footers + TB-LINK（taskLink 提供）
  const allFooters = [...(input.footers ?? [])]
  if (input.taskLink) {
    allFooters.push(`TB-LINK: ${input.taskLink}`)
  }
  const footer = allFooters.join('\n')

  // 2. 组装 commit-msg：首行 <emoji> <type>: <ticket> <subject>，body 与 footer 可选，各段间空行分隔
  const message = [
    `${mapping.emoji} ${mapping.commitType}: ${ticket} ${subject}`,
    input.body ?? '',
    footer,
  ]
    .filter(Boolean)
    .join('\n\n')

  console.error('=== commit-msg ===')
  console.error(message)
  console.error('==================')

  if (input.dryRun) {
    console.error('（dryRun 模式，未执行 git 操作）')
    return { message, committed: false }
  }

  const projectRoot = resolveProjectRoot()

  // 3. 校验已暂存改动（调用方负责 git add 选择性暂存本次任务相关文件，只提交已暂存内容、不 add）
  const staged = spawnSync('git', ['diff', '--cached', '--name-only'], {
    encoding: 'utf8',
    cwd: projectRoot,
  }).stdout.trim()
  if (!staged) {
    throw new Error(
      '没有已暂存的改动：请先用 git add 暂存本次任务相关文件。本工具只提交已暂存内容，不执行 git add',
    )
  }
  console.error('=== 本次提交（已暂存）===')
  console.error(staged)
  console.error('===========================')

  // 4a. CR 门禁：读最新 review 报告 → 三重校验
  const latest = readLatestReview(resolveReviewsDir())
  const gate = enforceReviewGate(latest, staged.split('\n').filter(Boolean))
  if (!gate.ok) {
    let guide: string
    if (gate.reason === 'no-report') {
      guide =
        '未找到 review 报告。请先对 `git diff --cached` 做 code review，再用 review_save_report 落盘报告（reviewedFiles 需覆盖当前 staged 文件）。'
    } else if (gate.reason === 'uncovered-files') {
      guide = `最新 review 报告未覆盖以下 staged 文件，请重新 review 这些改动：\n${gate.detail.map((f) => `  ${f}`).join('\n')}`
    } else {
      guide = `最新 review 报告含未解决的 P0/P1 问题，请修复后重新 review 再提交：\n${gate.detail.map((x) => `  ${x}`).join('\n')}`
    }
    console.error('=== CR 门禁：未通过 ===')
    console.error(guide)
    console.error('======================')
    throw new Error(`CR 门禁未通过：${guide}`)
  }
  console.error('=== CR 门禁：通过 ===')
  if (latest) {
    const p0p1 = latest.issues.filter((i) => i.severity === 'P0' || i.severity === 'P1')
    console.error(
      `review 摘要：verdict=${latest.verdict}，问题数=${latest.issues.length}（P0/P1 已解决：${p0p1.filter((i) => i.resolved).length}/${p0p1.length}）`,
    )
  }
  console.error('======================')

  // 4b. TDD 门禁：前端项目要求 review 报告含 TDD 证据/豁免
  const isFrontend = isFrontendProject(projectRoot)
  const tddGate = enforceTddGate(latest, isFrontend)
  if (!tddGate.ok) {
    const guide = [
      tddGate.detail[0],
      '请在重新 review 后带 tdd 参数调用 review_save_report：',
      '  走了 TDD → { applied: true, evidence: "行为契约/测试文件/RED→GREEN 简述" }',
      '  未走 TDD → { applied: false, exemptReason: "no-test-infra|non-frontend|no-behavior-change|user-optout" }',
    ].join('\n')
    console.error('=== TDD 门禁：未通过（前端项目） ===')
    console.error(guide)
    console.error('==================================')
    throw new Error(`TDD 门禁未通过（前端项目）：${guide}`)
  }
  if (isFrontend && latest?.tdd) {
    console.error(
      latest.tdd.applied
        ? `=== TDD 门禁：通过（applied，evidence：${latest.tdd.evidence}） ===`
        : `=== TDD 门禁：通过（豁免：${latest.tdd.exemptReason}${latest.tdd.exemptNote ? `，${latest.tdd.exemptNote}` : ''}） ===`,
    )
  }

  // 5. git commit（只提交已暂存内容；输出继承到终端）
  const r = spawnSync('git', ['commit', '-m', message], { stdio: 'inherit', cwd: projectRoot })
  if (r.status !== 0) {
    throw new Error(`git commit 失败（git exit ${r.status}），请检查暂存内容后重试`)
  }

  console.error('已提交')
  return { message, committed: true }
}
