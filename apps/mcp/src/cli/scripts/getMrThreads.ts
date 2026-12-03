#!/usr/bin/env node
// 拉取指定 MR 的所有评审 threads（过滤系统消息，默认只返回 unresolved）。原子工具：MR iid 显式传参。
// CLI 调试用法: node getMrThreads.js --mr-iid <iid> [--include-resolved]
import { getMergeRequestDiscussions, getMergeRequest } from '@easywork/gitlab'
import { resolveGitlabProjectId } from '../utils/getGitlabProjectId'
import { filterUnresolvedThreads } from '../utils/filterThreads'

/** MR thread 概要条目（来自 filterUnresolvedThreads）。 */
type Thread = { resolved?: boolean }

/**
 * 拉取指定 MR 的评审 threads 核心函数。
 * @param args 入参对象
 * @param args.mrIid MR 的 iid
 * @param args.includeResolved 是否包含已 resolve 的 threads（默认 false）
 * @returns { mr, threads, total, unresolved }
 */
export async function getMrThreads(args: {
  mrIid: number
  includeResolved?: boolean
}): Promise<unknown> {
  if (args.mrIid === undefined || args.mrIid === null || !Number.isFinite(Number(args.mrIid))) {
    throw new Error(`mrIid 必须是数字：${args.mrIid}`)
  }
  const mrIid = Number(args.mrIid)
  const includeResolved = args.includeResolved === true
  const projectId = resolveGitlabProjectId()

  console.error(`projectId : ${projectId}`)
  console.error(`mrIid    : ${mrIid}`)

  // MR 概要（web_url/title）与讨论并行拉取
  const [mr, discussions] = await Promise.all([
    getMergeRequest(projectId, mrIid) as Promise<{
      iid?: number
      web_url?: string
      title?: string
    }>,
    getMergeRequestDiscussions(projectId, mrIid),
  ])
  const threads = filterUnresolvedThreads(discussions, includeResolved) as Thread[]
  const unresolved = threads.filter((t) => !t.resolved).length

  return {
    mr: {
      iid: mrIid,
      web_url: mr.web_url ?? '',
      title: mr.title ?? '',
    },
    threads,
    total: threads.length,
    unresolved,
  }
}
