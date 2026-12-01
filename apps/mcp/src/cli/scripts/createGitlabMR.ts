import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { createMergeRequest } from '@easywork/gitlab'

const __dirname = dirname(fileURLToPath(import.meta.url))

/** 解析后的命令行参数（--key value 形式，值为字符串）。 */
type Args = Record<string, string>

/**
 * 解析 --key value 形式的命令行参数为 { key: value } 对象。
 * @param argv process.argv 切片后的参数数组
 * @returns 键值映射对象
 */
const parseArgs = (argv: string[]): Args => {
  const args: Args = {}
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      args[argv[i].slice(2)] = argv[i + 1]
      i++
    }
  }
  return args
}

try {
  const args = parseArgs(process.argv.slice(2))

  // 1. 必填校验
  const required = ['source-branch', 'target-branch', 'title', 'assignee-id']
  const missing = required.filter((k) => args[k] === undefined)
  if (missing.length) {
    console.error(`缺少必填参数：${missing.join(', ')}`)
    console.error(
      '用法: node createGitlabMR.js --source-branch <b> --target-branch <b> --title <t> --assignee-id <n> [--description <d>]',
    )
    process.exit(1)
  }

  // 2. assignee-id 转数字校验
  const assigneeId = Number(args['assignee-id'])
  if (!Number.isFinite(assigneeId)) {
    console.error(`--assignee-id 必须是数字：${args['assignee-id']}`)
    process.exit(1)
  }

  // 3. 组装 payload（仅放提供的字段，description 可选）
  const payload: {
    source_branch: string
    target_branch: string
    title: string
    assignee_id: number
    description?: string
  } = {
    source_branch: args['source-branch'],
    target_branch: args['target-branch'],
    title: args['title'],
    assignee_id: assigneeId,
  }
  if (args['description'] !== undefined) {
    payload.description = args['description']
  }

  // 4. project_id 由独立的 getGitlabProjectId.js CLI 解析（从 origin），子进程调用获取
  const idRes = spawnSync('node', [join(__dirname, 'getGitlabProjectId.js')], { encoding: 'utf8' })
  if (idRes.status !== 0) {
    console.error(`获取 project_id 失败：${idRes.stderr.trim()}`)
    process.exit(1)
  }
  const projectId = idRes.stdout.trim()
  console.error(`projectId : ${projectId}`)

  // 5. 调用封装的接口创建 MR，结果以 JSON 输出
  console.error('创建 MR 中...')
  const mr = await createMergeRequest(projectId, payload)
  console.log(JSON.stringify(mr))
} catch (err) {
  console.error(`错误：${(err as Error).message}`)
  process.exit(1)
}
