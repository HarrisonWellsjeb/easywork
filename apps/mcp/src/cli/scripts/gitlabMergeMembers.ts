import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { getMergeMembers } from '@easywork/gitlab'

const __dirname = dirname(fileURLToPath(import.meta.url))

try {
  // 1. project_id 由独立的 getGitlabProjectId.js CLI 解析（从 origin），子进程调用获取
  const r = spawnSync('node', [join(__dirname, 'getGitlabProjectId.js')], { encoding: 'utf8' })
  if (r.status !== 0) {
    console.error(`获取 project_id 失败：${r.stderr.trim()}`)
    process.exit(1)
  }
  const projectId = r.stdout.trim()

  // 过程信息走 stderr，结果走 stdout（管道友好）
  console.error(`projectId : ${projectId}`)

  // 2. 每次实时回源拉取有合并权限的成员（不缓存），stdout 为纯 JSON，模型消费形态不变。
  const members = await getMergeMembers(projectId)
  console.log(JSON.stringify(members))
} catch (err) {
  console.error(`错误：${(err as Error).message}`)
  process.exit(1)
}
