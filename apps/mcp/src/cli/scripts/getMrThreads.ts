#!/usr/bin/env node
// 拉取指定 MR 的所有评审 threads（过滤系统消息，默认只返回 unresolved）。原子工具：MR iid 显式传参。
// 用法: node getMrThreads.js --mr-iid <iid> [--include-resolved]
import { getMergeRequestDiscussions, getMergeRequest } from '@easywork/gitlab'
import { resolveGitlabProjectId } from '../utils/getGitlabProjectId'
import { filterUnresolvedThreads } from '../utils/filterThreads'

type Args = Record<string, string | boolean>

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

const args = parseArgs(process.argv.slice(2), ['include-resolved'])

if (!args['mr-iid']) {
  console.error('缺少必填参数：--mr-iid <iid>')
  console.error('用法: node getMrThreads.js --mr-iid <iid> [--include-resolved]')
  process.exit(1)
}

const mrIid = Number(args['mr-iid'])
if (!Number.isFinite(mrIid)) {
  console.error(`--mr-iid 必须是数字：${args['mr-iid']}`)
  process.exit(1)
}
const includeResolved = args['include-resolved'] === true
const projectId = resolveGitlabProjectId()

console.error(`projectId : ${projectId}`)
console.error(`mrIid    : ${mrIid}`)

try {
  // MR 概要（web_url/title）与讨论并行拉取
  const [mr, discussions] = await Promise.all([
    getMergeRequest(projectId, mrIid) as Promise<{
      iid?: number
      web_url?: string
      title?: string
    }>,
    getMergeRequestDiscussions(projectId, mrIid),
  ])
  const threads = filterUnresolvedThreads(discussions, includeResolved)
  const unresolved = threads.filter((t) => !t.resolved).length

  console.log(
    JSON.stringify({
      ok: true,
      mr: {
        iid: mrIid,
        web_url: mr.web_url ?? '',
        title: mr.title ?? '',
      },
      threads,
      total: threads.length,
      unresolved,
    }),
  )
} catch (e) {
  console.log(
    JSON.stringify({
      ok: false,
      code: 1,
      message: e instanceof Error ? e.message : String(e),
    }),
  )
}
