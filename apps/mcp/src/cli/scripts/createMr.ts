#!/usr/bin/env node
// 创建 gitlab MR：从最新 commit 提取 title/description → 创建 MR（push 由宿主 agent 负责）。
// listBranchCommits 走 GitLab compare API 列出源分支相对目标分支的 commit。
// 原子工具：projectId / 分支显式传参，不依赖任务目录元数据。
// CLI 调试用法:
//   node createMr.js --project-id <pid> --target-branch <b> --assignee-id <n> --source-branch <b> [--title <t>] [--description <d>] [--dry-run]
//   node createMr.js --list-commits --project-id <pid> --source-branch <b> --target-branch <b>
import { spawnSync } from 'node:child_process'
import { resolveProjectRoot } from '../utils/projectRoot'
import { createMergeRequest, compareBranches, type CreateMergeRequestPayload } from '@easywork/gitlab'

/** 创建 MR 入参。 */
export interface CreateGitlabMrArgs {
  /** GitLab 项目 ID（URL 编码的项目全路径） */
  projectId: string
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
  /** 仅演示流程，不创建 MR */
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
 * @returns spawnSync 结果（status 与 utf8 字符串 stdout/stderr）
 */
const git = (args: string[]): { status: number | null; stdout: string; stderr: string } => {
  const r = spawnSync('git', args, { encoding: 'utf8', cwd: resolveProjectRoot() })
  return {
    status: typeof r.status === 'number' ? r.status : null,
    stdout: typeof r.stdout === 'string' ? r.stdout : '',
    stderr: typeof r.stderr === 'string' ? r.stderr : '',
  }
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

/** 把 GitLab commit（title/message）转为 subject/body 结构（message 首行为 subject）。 */
const toCommitInfo = (c: { title: string; message: string }): CommitInfo => {
  const [subject = '', ...rest] = c.message.split('\n')
  return { subject: subject.trim(), body: rest.join('\n').trim() }
}

/**
 * 列出源分支相对目标分支的全部 commit（GitLab compare API，按时间正序 旧→新）。
 * @param projectId GitLab 项目 ID
 * @param sourceBranch 源分支
 * @param targetBranch 目标分支
 * @returns { commits, count }
 */
export async function listBranchCommits(
  projectId: string,
  sourceBranch: string,
  targetBranch: string,
): Promise<unknown> {
  if (!sourceBranch) {
    throw new Error('缺少必填参数：sourceBranch')
  }
  if (!targetBranch) {
    throw new Error('缺少必填参数：targetBranch')
  }
  const { commits } = await compareBranches(projectId, targetBranch, sourceBranch)
  // compare API 返回新→旧，转为 旧→新 正序
  const list = commits.reverse().map(toCommitInfo)
  return { commits: list, count: list.length }
}

/**
 * 创建 GitLab MR 核心流程：校验参数 → 确定分支/title/description → 创建 MR。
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

  const dryRun = args.dryRun === true

  // 2. 分支：source 缺省取当前分支（git branch --show-current）
  const sourceBranch = args.sourceBranch ?? git(['branch', '--show-current']).stdout.trim()
  if (!sourceBranch) {
    throw new Error('无法确定源分支：请传 sourceBranch（当前不在任何分支上）')
  }
  const targetBranch = args.targetBranch

  // 3. title/description：显式传参覆盖，否则取最新一条 commit（body 为空则不带 description）
  const { subject, body } = readLastCommit()
  const title = args.title ?? subject
  const description = args.description ?? body

  console.error(`projectId     : ${args.projectId}`)
  console.error(`source-branch : ${sourceBranch}`)
  console.error(`target-branch : ${targetBranch}`)
  console.error(`assignee-id   : ${assigneeId}`)
  console.error(`title         : ${title}`)

  if (dryRun) {
    console.error('（dryRun，未创建 MR）')
    return { dryRun: true, source_branch: sourceBranch, target_branch: targetBranch, title }
  }

  // 4. 组装 payload（description 仅在非空时带上）
  const payload: CreateMergeRequestPayload = {
    source_branch: sourceBranch,
    target_branch: targetBranch,
    title,
    assignee_id: assigneeId,
  }
  if (description) {
    payload.description = description
  }

  // 5. 创建 MR，返回完整 MR JSON（iid/web_url 供后续操作锚定）
  console.error('创建 MR 中...')
  return createMergeRequest(args.projectId, payload)
}
