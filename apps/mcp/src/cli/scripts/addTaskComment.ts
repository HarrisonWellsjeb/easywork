#!/usr/bin/env node
/**
 * 发表任务评论（CLI 入口）。
 * 用法: node addTaskComment.js --tb-id <短编号> [--mr | --content <评论内容>]
 */
import { sendTaskComment } from '../utils/addTaskComment'

const USAGE =
  '用法: node addTaskComment.js --tb-id <短编号> [--mr | --content <评论内容>] [--render-mode <格式>] [--file-tokens a,b] [--mention-user-ids a,b]\n' +
  '      node addTaskComment.js --content <评论内容> --task-id <长id>'

const toArray = (v: string | undefined): string[] | undefined =>
  v === undefined
    ? undefined
    : v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)

const argv = process.argv.slice(2)
const args: Record<string, string | boolean | undefined> = {}
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const key = argv[i].slice(2)
    if (key === 'mr') {
      args[key] = true
    } else {
      args[key] = argv[i + 1]
      i++
    }
  }
}

sendTaskComment({
  taskId: args['task-id'] as string | undefined,
  tbId: args['tb-id'] as string | undefined,
  mr: args.mr === true,
  content: args['content'] as string | undefined,
  renderMode: args['render-mode'] as string | undefined,
  fileTokens: toArray(args['file-tokens'] as string | undefined),
  mentionUserIds: toArray(args['mention-user-ids'] as string | undefined),
})
  .then((res) => console.log(JSON.stringify(res)))
  .catch((err: Error) => {
    console.error(`错误：${err.message}`)
    if (/必须提供 --tb-id 或 --task-id/.test(err.message)) console.error(USAGE)
    process.exit(1)
  })
