import { resolveGitlabProjectId } from '../utils/getGitlabProjectId'
import { getMergeRequest } from '@easywork/gitlab'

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
  if (args['mr-iid'] === undefined) {
    console.error('缺少必填参数：mr-iid')
    console.error('用法: node getGitlabMR.js --mr-iid <iid>')
    process.exit(1)
  }

  // 2. mr-iid 转数字校验
  const mrIid = Number(args['mr-iid'])
  if (!Number.isFinite(mrIid)) {
    console.error(`--mr-iid 必须是数字：${args['mr-iid']}`)
    process.exit(1)
  }

  // 3. 从 git origin 解析 project_id（过程信息走 stderr，结果走 stdout，管道友好）
  const projectId = resolveGitlabProjectId()
  console.error(`projectId : ${projectId}`)
  console.error(`mrIid : ${mrIid}`)

  // 4. 查询 MR 信息，结果以 JSON 输出（state/title/target_branch/source_branch）
  const mr = await getMergeRequest(projectId, mrIid)
  console.log(JSON.stringify(mr))
} catch (err) {
  console.error(`错误：${(err as Error).message}`)
  process.exit(1)
}
