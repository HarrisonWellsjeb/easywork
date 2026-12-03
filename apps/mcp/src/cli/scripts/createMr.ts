#!/usr/bin/env node
// 一站式创建 gitlab MR：push 源分支 → 从最新 commit 提取 title/description
// → 解析 project_id → 创建 MR。原子工具：分支显式传参，不依赖任务目录元数据。
// CLI 调试用法:
//   node createMr.js --target-branch <b> --assignee-id <n> [--source-branch <b>] [--title <t>] [--description <d>] [--no-push] [--dry-run]
//   node createMr.js --list-commits --target-branch <b>
import { spawnSync } from 'node:child_process'
import { resolveGitlabProjectId } from '../utils/getGitlabProjectId'
import { resolveProjectRoot } from '../utils/projectRoot'
import { createMergeRequest, type CreateMergeRequestPayload } from '@easywork/gitlab'

/** 创建 MR 入参。 */
export interface CreateGitlabMrArgs {
  /** 目标分支（如 release/xxx） */
  targetBranch: string
  /** 指派人的 GitLab 用户 id（数字） */
  assigneeId: number
  /** 源分支；缺省取当前分支 */
  sourceBranch?: string
  /** MR 标题；缺省取最新一条 commit subject */
  title?: string
  /** MR 描述；缺省取最新一条 commit body（为空则不带） */
  description?: string
  /** 是否跳过 git push（默认推送） */
  noPush?: boolean
  /** 仅演示流程，不执行 push / 创建 MR */
  dryRun?: boolean
}

/** 最新一条 commit 的 subject（首行）与 body（首行之后全文）。 */
interface CommitInfo {
  subject: string
  body: string
}

/**
 * 在用户项目根（开发仓库）执行 git，输出直接继承到终端。
 * @param args git 子命令参数数组
 * @returns spawnSync 结果（stdout/stderr 为 utf8 字符串）
 */
const git = (args: string[]): { status: number | null; stdout: string; stderr: string } =>
  spawnSync('git', args, { encoding: 'utf8', cwd: resolveProjectRoot() }) as unknown as {
    status: number | null
    stdout: string
    stderr: string
  }

/** 当前分支名（git branch --show-current）。 */
const currentBranch = (): string => git(['branch', '--show-current']).stdout.trim()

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
    throw new Error(`git log ${range} 失败：${r.stderr.trim()}`)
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

/**
 * 列出 target..HEAD 之间所有 commit（--list-commits 模式核心）。
 * @param targetBranch 目标分支
 * @returns { commits, count }
 */
export async function listBranchCommits(targetBranch: string): Promise<unknown> {
  if (!targetBranch) {
    throw new Error('缺少必填参数：targetBranch')
  }
  const commits = readAllCommits(targetBranch)
  return { commits, count: commits.length }
}

/**
 * 创建 GitLab MR 核心流程：校验参数 → 确定分支/title/description → push → 创建 MR。
 * @param args 强类型入参（见 CreateGitlabMrArgs）
 * @returns GitLab MR 对象（iid/web_url 等供后续操作锚定）
 */
export async function createGitlabMr(args: CreateGitlabMrArgs): Promise<unknown> {
  // 1. 必填校验
  if (!args.targetBranch) {
    throw new Error('缺少必填参数：targetBranch')
  }
  const assigneeId = Number(args.assigneeId)
  if (!Number.isFinite(assigneeId)) {
    throw new Error(`assigneeId 必须是数字：${args.assigneeId}`)
  }

  const noPush = args.noPush === true
  const dryRun = args.dryRun === true

  // 3. 分支：source 缺省取当前分支
  const sourceBranch = args.sourceBranch ?? currentBranch()
  if (!sourceBranch) {
    throw new Error('无法确定源分支：请传 sourceBranch（当前不在任何分支上）')
  }
  const targetBranch = args.targetBranch

  // 4. title/description：显式传参覆盖，否则取最新一条 commit（body 为空则不带 description）
  const { subject, body } = readLastCommit()
  const title = args.title ?? subject
  const description = args.description ?? body

  console.error(`source-branch : ${sourceBranch}`)
  console.error(`target-branch : ${targetBranch}`)
  console.error(`assignee-id   : ${assigneeId}`)
  console.error(`title         : ${title}`)
  console.error(`push          : ${noPush ? '跳过（noPush）' : '是'}`)

  if (dryRun) {
    console.error('（dryRun，未执行 push / 创建 MR）')
    return { dryRun: true, source_branch: sourceBranch, target_branch: targetBranch, title }
  }

  // 5. push（默认），把本地提交推到远程 source-branch
  if (!noPush) {
    // -u 关联本地 sourceBranch 与远程分支，避免失手 git push 误推到主分支
    const r = spawnSync('git', ['push', '-u', 'origin', sourceBranch], {
      stdio: 'inherit',
      cwd: resolveProjectRoot(),
    })
    if (r.status !== 0) {
      throw new Error(`git push 失败（git exit ${r.status}）`)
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

  // 8. 创建 MR，返回完整 MR JSON（iid/web_url 供后续操作锚定）
  console.error('创建 MR 中...')
  return createMergeRequest(projectId, payload)
}
