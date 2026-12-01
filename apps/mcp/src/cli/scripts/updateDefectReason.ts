#!/usr/bin/env node
// 回写缺陷任务的「缺陷原因和修复方案」自定义字段（富文本）。原子工具：reason 显式传参。
// 用法: node updateDefectReason.js --tb-id <短编号> --reason <markdown> [--task-id <长id>]
import {
  getTaskDetail,
  createRtfToken,
  updateTaskCustomfield,
  DEFECT_REASON_CFID,
} from '@easywork/teambition'

type Args = Record<string, string>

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

const FIELD_TITLE = '缺陷原因和修复方案'

const args = parseArgs(process.argv.slice(2))

if ((!args['tb-id'] && !args['task-id']) || !args['reason']) {
  console.error(
    '用法: node updateDefectReason.js --tb-id <短编号> --reason <markdown> [--task-id <长id>]',
  )
  console.error('示例: node updateDefectReason.js --tb-id LTNQ-19995 --reason "根因：..."')
  process.exit(1)
}

const reason = args['reason'] as string
if (!reason.trim()) {
  console.error('--reason 不能为空')
  process.exit(1)
}

try {
  // 1. 定位 taskId：优先 --task-id，否则按短编号查询
  let taskId = args['task-id'] as string | undefined
  if (!taskId) {
    const detail = (await getTaskDetail([args['tb-id'] as string])) as {
      result?: Array<{ taskId?: string }>
    }
    taskId = detail?.result?.[0]?.taskId
    if (!taskId) {
      console.error(`按短编号 ${args['tb-id']} 未查到任务（缺 taskId）`)
      process.exit(1)
    }
  }
  console.error(`taskId : ${taskId}`)

  // 2. 创建富文本 token 并回写自定义字段
  const token = await createRtfToken(`task:${taskId}`, reason)
  if (!token) {
    console.error('未拿到 rtfValueToken')
    process.exit(1)
  }
  const res = await updateTaskCustomfield(taskId, DEFECT_REASON_CFID, [
    { title: FIELD_TITLE, metaString: token },
  ])
  console.log(JSON.stringify({ ok: true, taskId, field: FIELD_TITLE }))
  void res
} catch (err) {
  console.error(`错误：${(err as Error).message}`)
  process.exit(1)
}
