#!/usr/bin/env node
// 一站式创建 gitlab MR：push 源分支 → 从最新 commit 提取 title/description
// → 解析 project_id → 创建 MR。原子工具：分支显式传参，不依赖任务目录元数据。
// 用法: node createMr.js --target-branch <b> --assignee-id <n> [--source-branch <b>] [--title <t>] [--description <d>] [--no-push] [--dry-run]
//
// --list-commits 模式：不创建 MR，仅输出 target..HEAD 之间所有 commit 的 JSON。
// 用法: node createMr.js --list-commits --target-branch <b>
import { spawnSync } from 'node:child_process'
import { resolveGitlabProjectId } from '../utils/getGitlabProjectId'
import { resolveProjectRoot } from '../utils/projectRoot'
import { createMergeRequest, type CreateMergeRequestPayload } from '@easywork/gitlab'

/** 用户项目根（git 命令在此执行，而非本进程 cwd）。 */
const PROJECT_ROOT = resolveProjectRoot()

/** 解析后的命令行参数（布尔开关或字符串值）。 */
type Args = Record<string, string | boolean>

/** spawnSync 返回的 stdout 字符串（encoding 已指定 utf8）。 */
type SpawnResult = { status: number | null; stdout: string; stderr: string }

/**
 * 解析命令行参数。booleans 中的 key 视为布尔开关（不带值，出现即 true）；其余为 --key value。
 * @param argv process.argv 切片后的参数数组
 * @param booleans 视为布尔开关的 key 列表
 * @returns 键值映射对象（布尔开关为 true，其余为字符串）
 */
const parseArgs = (argv: string[], booleans: string[] = []): Args => {
  const args: Args = {}
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2)
      if (booleans.includes(key)) {
        args[key] = true
      } else {
        args[key] = argv[i + 1]
        i++
      }
    }
  }
  return args
}

/**
 * 在用户项目根（开发仓库）执行 git，输出直接继承到终端。
 * @param args git 子命令参数数组
 * @returns spawnSync 结果（stdout/stderr 为 utf8 字符串）
 */
const git = (args: string[]): SpawnResult =>
  spawnSync('git', args, { encoding: 'utf8', cwd: PROJECT_ROOT }) as unknown as SpawnResult

/** 当前分支名（git branch --show-current）。 */
const currentBranch = (): string => git(['branch', '--show-current']).stdout.trim()

/** 最新一条 commit 的 subject（首行）与 body（首行之后全文）。 */
interface CommitInfo {
  subject: string
  body: string
}

/**
 * 取最新一条 commit 的 subject 与 body。
 * @returns 包含 subject 与 body 的对象
 */
const readLastCommit = (): CommitInfo => {
  const subject = git(['log', '-1', '--pretty=%s']).stdout.trim()
  const body = git(['log', '-1', '--pretty=%b']).stdout.trim()
  return { subject, body }
}

/**
 * 取 target..HEAD 之间所有 commit（每条含 subject 与 body），按时间正序（旧→新）。
 * @param targetBranch 目标分支（如 release/xxx）
 * @returns commit 列表（旧→新）
 */
const readAllCommits = (targetBranch: string): CommitInfo[] => {
  const range = `${targetBranch}..HEAD`
  const r = git(['log', '--reverse', '--pretty=format:---COMMIT---%n%s%n%b', range])
  if (r.status !== 0) {
    console.error(`git log ${range} 失败：${r.stderr.trim()}`)
    process.exit(1)
  }
  const raw = r.stdout
  const commits: CommitInfo[] = []
  const blocks = raw.split('---COMMIT---\n').filter(Boolean)
  for (const block of blocks) {
    const lines = block.split('\n')
    const subject = lines[0]?.trim() ?? ''
    const body = lines.slice(1).join('\n').trim()
    commits.push({ subject, body })
  }
  return commits
}

const USAGE = [
  '用法: node createMr.js --target-branch <b> --assignee-id <n> [--source-branch <b>] [--title <t>] [--description <d>] [--no-push]',
  '      node createMr.js --list-commits --target-branch <b>',
  '示例: node createMr.js --target-branch release-1.2.0 --assignee-id 29',
].join('\n')

const args = parseArgs(process.argv.slice(2), ['no-push', 'dry-run', 'list-commits'])

// 0. --list-commits 模式：输出所有 commit JSON，不创建 MR
if (args['list-commits'] === true) {
  if (!args['target-branch']) {
    console.error(`缺少必填参数：--target-branch <b>\n${USAGE}`)
    process.exit(1)
  }
  const commits = readAllCommits(String(args['target-branch']))
  console.log(JSON.stringify({ commits, count: commits.length }))
  process.exit(0)
}

// 1. 必填校验
if (!args['target-branch'] || !args['assignee-id']) {
  console.error(`缺少必填参数：--target-branch <b> 与 --assignee-id <n>\n${USAGE}`)
  process.exit(1)
}

// 2. assignee-id 转数字校验
const assigneeId = Number(args['assignee-id'])
if (!Number.isFinite(assigneeId)) {
  console.error(`--assignee-id 必须是数字：${args['assignee-id']}`)
  process.exit(1)
}

const noPush = args['no-push'] === true
const dryRun = args['dry-run'] === true

// 3. 分支：source 缺省取当前分支
const sourceBranch =
  typeof args['source-branch'] === 'string' ? args['source-branch'] : currentBranch()
if (!sourceBranch) {
  console.error('无法确定源分支：请传 --source-branch（当前不在任何分支上）')
  process.exit(1)
}
const targetBranch = String(args['target-branch'])

// 4. title/description：--title/--description 覆盖，否则取最新一条 commit（body 为空则不带 description）
const { subject, body } = readLastCommit()
const title = typeof args['title'] === 'string' ? args['title'] : subject
const description = typeof args['description'] === 'string' ? args['description'] : body

console.error(`source-branch : ${sourceBranch}`)
console.error(`target-branch : ${targetBranch}`)
console.error(`assignee-id   : ${assigneeId}`)
console.error(`title         : ${title}`)
console.error(`push          : ${noPush ? '跳过（--no-push）' : '是'}`)

if (dryRun) {
  console.error('（--dry-run，未执行 push / 创建 MR）')
  process.exit(0)
}

// 5. push（默认），把本地提交推到远程 source-branch
if (!noPush) {
  // -u 关联本地 sourceBranch 与远程分支，避免失手 git push 误推到主分支
  const r = spawnSync('git', ['push', '-u', 'origin', sourceBranch], {
    stdio: 'inherit',
    cwd: PROJECT_ROOT,
  })
  if (r.status !== 0) {
    console.error(`git push 失败（git exit ${r.status}）`)
    process.exit(1)
  }
}

// 6. project_id 由 utils 从 origin 解析
const projectId = resolveGitlabProjectId()
console.error(`projectId     : ${projectId}`)

// 7. 组装 payload（description 仅在非空时带上）
const payload: CreateMergeRequestPayload = {
  source_branch: sourceBranch,
  target_branch: targetBranch,
  title,
  assignee_id: assigneeId,
}
if (description) {
  payload.description = description
}

// 8. 创建 MR，stdout 输出完整 MR JSON（iid/web_url 供后续操作锚定），过程信息走 stderr
console.error('创建 MR 中...')
const mr = (await createMergeRequest(projectId, payload)) as Record<string, unknown>
console.log(JSON.stringify(mr))
