#!/usr/bin/env node
// 在指定 MR discussion thread 下回复评论，可选 resolve，可选先 push。原子工具：MR iid / 分支显式传参。
// 用法: node replyMrThread.js --mr-iid <iid> --discussion-id <did> --body <text> [--resolve] [--branch <name>]
import { spawnSync } from 'node:child_process'
import { createMergeRequestNote, resolveDiscussion } from '@easywork/gitlab'
import { resolveGitlabProjectId } from '../utils/getGitlabProjectId'
import { resolveProjectRoot } from '../utils/projectRoot'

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

const args = parseArgs(process.argv.slice(2), ['resolve'])

if (!args['mr-iid'] || !args['discussion-id'] || !args['body']) {
  console.error('缺少必填参数：--mr-iid <iid> --discussion-id <did> --body <text>')
  console.error(
    '用法: node replyMrThread.js --mr-iid <iid> --discussion-id <did> --body <text> [--resolve] [--branch <name>]',
  )
  process.exit(1)
}

const mrIid = Number(args['mr-iid'])
if (!Number.isFinite(mrIid)) {
  console.error(`--mr-iid 必须是数字：${args['mr-iid']}`)
  process.exit(1)
}
const discussionId = args['discussion-id'] as string
const body = args['body'] as string
const shouldResolve = args['resolve'] === true
const pushBranch = typeof args['branch'] === 'string' ? (args['branch'] as string) : ''
const projectId = resolveGitlabProjectId()

// 可选 push：先推送修复代码再回复（git push -u origin <branch>，在用户项目根执行）
if (pushBranch) {
  console.error(`git push -u origin ${pushBranch}`)
  const r = spawnSync('git', ['push', '-u', 'origin', pushBranch], {
    stdio: 'inherit',
    cwd: resolveProjectRoot(),
  })
  if (r.status !== 0) {
    console.log(
      JSON.stringify({ ok: false, code: 1, message: `git push 失败（exit ${r.status}）` }),
    )
    process.exit(0)
  }
}

console.error(`projectId    : ${projectId}`)
console.error(`mrIid        : ${mrIid}`)
console.error(`discussionId : ${discussionId}`)
console.error(`body         : ${body.slice(0, 80)}${body.length > 80 ? '...' : ''}`)
console.error(`resolve      : ${shouldResolve}`)

try {
  const note = await createMergeRequestNote(projectId, mrIid, discussionId, body)
  console.error(`回复成功：note_id=${note.id}`)

  let resolved = false
  if (shouldResolve) {
    try {
      await resolveDiscussion(projectId, mrIid, discussionId, true)
      resolved = true
      console.error(`已 resolve discussion: ${discussionId}`)
    } catch (e) {
      console.error(`resolve 失败（评论已发出）：${e instanceof Error ? e.message : String(e)}`)
    }
  }

  console.log(
    JSON.stringify({
      ok: true,
      discussion_id: discussionId,
      note_id: note.id,
      resolved,
      pushed: Boolean(pushBranch),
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
