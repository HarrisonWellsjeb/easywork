#!/usr/bin/env node
/**
 * 修改任务流转状态（CLI 入口）。
 * 用法: node updateTaskTfs.js --status <状态名> --tb-id <短编号>
 */
import { changeTaskStatus } from '../utils/updateTaskTfs'

const argv = process.argv.slice(2)
const args: Record<string, string | boolean | undefined> = {}
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const key = argv[i].slice(2)
    if (key === 'list') {
      args[key] = true
    } else {
      args[key] = argv[i + 1]
      i++
    }
  }
}

changeTaskStatus({
  status: args['status'] as string | undefined,
  tbId: args['tb-id'] as string | undefined,
  taskId: args['task-id'] as string | undefined,
  note: args['note'] as string | undefined,
  list: args.list === true,
})
  .then((out: unknown) => {
    const result = out as {
      list?: boolean
      nodes?: Array<{ kind?: string; name?: string; id?: string }>
    }
    if (result.list) {
      console.error('可用流程节点（按工作流顺序）:')
      for (const n of result.nodes || []) {
        console.error(`  [${(n.kind || '').padEnd(6)}] ${n.name}  →  ${n.id}`)
      }
      process.exit(0)
    }
    console.log(JSON.stringify(out))
  })
  .catch((err: Error) => {
    console.error(`错误：${err.message}`)
    process.exit(1)
  })
