import { writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { getTaskDetail, searchScenarioFieldConfig } from '@easywork/teambition'
import { buildTaskUrl } from '../utils/buildTaskUrl'
import { resolveWorkflowRoot } from '../utils/projectRoot'
import { taskFilePath, ensureMetaDir } from '../utils/taskMeta'

// 解析命令行参数为 { key: value } 对象
// booleans 中的 key 视为布尔开关（不带值，出现即 true），如 --out
const parseArgs = (
  argv: string[],
  booleans: string[] = [],
): Record<string, string | boolean | undefined> => {
  const args: Record<string, string | boolean | undefined> = {}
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

// 只保留需要的字段，其余丢弃，避免上下文浪费
interface PickedTask {
  ancestorIds?: string[]
  content?: string
  customfields?: unknown
  note?: string
  projectId?: string
  sfcId?: string
  sprintId?: string
  taskId?: string
  tfsId?: string
}
const pickFields = (task: Record<string, unknown>): PickedTask => {
  const { ancestorIds, content, customfields, note, projectId, sfcId, sprintId, taskId, tfsId } =
    task
  return {
    ancestorIds,
    content,
    customfields,
    note,
    projectId,
    sfcId,
    sprintId,
    taskId,
    tfsId,
  } as PickedTask
}

try {
  const args = parseArgs(process.argv.slice(2), ['out'])

  // 1. 必填校验
  if (args['short-ids'] === undefined) {
    console.error('缺少必填参数：short-ids')
    console.error('用法: node getTbTask.js --short-ids <id1,id2,...> [--out]')
    console.error('示例: node getTbTask.js --short-ids LTNQ-19995')
    console.error('      node getTbTask.js --short-ids LTNQ-19995,LTNQ-19996')
    console.error(
      '      node getTbTask.js --short-ids LTNQ-19995 --out   # 按短编号写入 workflow/<shortId>/task.json，一任务一目录',
    )
    process.exit(1)
  }

  // 2. 逗号分隔的 shortIds 拆成数组（兼容空格）
  const shortIds = String(args['short-ids'])
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (shortIds.length === 0) {
    console.error(`--short-ids 不能为空：${args['short-ids']}`)
    process.exit(1)
  }

  // 3. 查询任务详情（过程信息走 stderr，结果走 stdout，管道友好）
  console.error(`shortIds : ${shortIds.join(', ')}`)

  const detail = (await getTaskDetail(shortIds)) as { result?: Record<string, unknown>[] }
  const tasks: Record<string, unknown>[] = Array.isArray(detail?.result) ? detail.result : []
  console.error(`命中任务 : ${tasks.length}`)

  // 4. 只提取白名单字段
  const picked = tasks.map(pickFields)

  // 5. 按任务涉及的项目查询任务类型（scenariofieldconfig），
  //    构建 sfcId -> name 映射表（跨项目时各查一次，避免错误映射）
  const projectIds = [...new Set(picked.map((t) => t.projectId).filter(Boolean))] as string[]
  const sfcNameMap: Record<string, string> = {}
  for (const projectId of projectIds) {
    const sfcRes = (await searchScenarioFieldConfig(projectId)) as {
      result?: Array<{ id: string; name: string }>
    }
    for (const sfc of sfcRes?.result || []) {
      sfcNameMap[sfc.id] = sfc.name
    }
  }

  // 6. 用 sfcId 映射出任务类型名 sfcName，拼到结果上
  const missing = new Set<string>()
  const result = picked.map((t) => {
    const sfcName = t.sfcId ? sfcNameMap[t.sfcId] : undefined
    if (t.sfcId && sfcName === undefined) missing.add(t.sfcId)
    // 拼接任务前台链接（缺 id 时留空，不影响主流程）
    let link: string | null
    try {
      link = buildTaskUrl(t.projectId || '', t.sprintId || '', t.taskId || '')
    } catch {
      link = null
    }
    return { ...t, sfcName: sfcName ?? null, link }
  })

  if (missing.size) {
    console.error(`未匹配到任务类型的 sfcId：${[...missing].join(', ')}`)
  }

  // 7. 输出
  //    带 --out 时：一个 shortId 一个文件，文件内容为该任务对象（不套数组）；
  //                 未命中该 shortId 的文件不生成，并在 stderr 提示。
  //    不带 --out 时：结果走 stdout，单任务输出对象、多任务输出数组（管道友好）。
  if (args['out']) {
    // 固定写入插件根目录下的 workflow/<shortId>/，一个 shortId 一个子目录（流程实例）
    const outDir = resolveWorkflowRoot()
    // shortId（如 LTNQ-19995）的数字部分等于任务的 uniqueId（如 19995），
    // 按数字对齐，不依赖后端是否返回 shortId/前缀，也不受返回顺序影响
    const byNumber = new Map<string, (typeof result)[number]>(
      tasks.map((raw, i) => [String(raw.uniqueId), result[i]]),
    )
    for (const shortId of shortIds) {
      const num = shortId.split('-').pop()!
      const item = byNumber.get(num)
      if (!item) {
        console.error(`未命中 ${shortId}，跳过写文件`)
        continue
      }
      const taskDir = resolve(outDir, shortId)
      mkdirSync(taskDir, { recursive: true })
      ensureMetaDir(taskDir)
      const file = taskFilePath(taskDir, 'task.json')
      writeFileSync(file, JSON.stringify(item, null, 2) + '\n', 'utf8')
      console.error(`已写入：${file}`)
    }
  } else {
    console.log(JSON.stringify(result.length === 1 ? result[0] : result))
  }
} catch (err) {
  console.error(`错误：${(err as Error).message}`)
  process.exit(1)
}
