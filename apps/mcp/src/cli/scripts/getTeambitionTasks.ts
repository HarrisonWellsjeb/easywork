import { getTaskDetail, searchScenarioFieldConfig } from '@easywork/teambition'
import { buildTaskUrl } from '../utils/buildTaskUrl'

/** 只保留需要的字段，其余丢弃，避免上下文浪费 */
interface PickedTask {
  ancestorIds?: string[]
  content?: string
  customfields?: unknown
  executorId?: string
  note?: string
  projectId?: string
  sfcId?: string
  sprintId?: string
  taskId?: string
  tfsId?: string
}
const pickFields = (task: Record<string, unknown>): PickedTask => {
  const {
    ancestorIds,
    content,
    customfields,
    executorId,
    note,
    projectId,
    sfcId,
    sprintId,
    taskId,
    tfsId,
  } = task
  return {
    ancestorIds,
    content,
    customfields,
    executorId,
    note,
    projectId,
    sfcId,
    sprintId,
    taskId,
    tfsId,
  } as PickedTask
}

/** getTeambitionTasks options。 */
export interface GetTeambitionTasksOptions {
  /** 必填。逗号分隔的任务短编号列表（如 LTNQ-19995,LTNQ-19996） */
  shortIds: string
}

/**
 * 查询 Teambition 任务详情：提取白名单字段、映射任务类型名（sfcName）并拼接前台链接。
 * 原子工具：查询后直接返回数据，不落盘。
 * @param options.shortIds 必填，逗号分隔的短编号
 * @returns 单任务返回对象、多任务返回数组
 */
export async function getTeambitionTasks(options: GetTeambitionTasksOptions): Promise<unknown> {
  const { shortIds: shortIdsRaw } = options

  // 1. 必填校验
  if (shortIdsRaw === undefined || shortIdsRaw === null) {
    throw new Error('缺少必填参数：shortIds')
  }

  // 2. 逗号分隔的 shortIds 拆成数组（兼容空格）
  const shortIds = String(shortIdsRaw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (shortIds.length === 0) {
    throw new Error(`shortIds 不能为空：${shortIdsRaw}`)
  }

  // 3. 查询任务详情（过程信息走 stderr）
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

  // 7. 返回结果（单任务输出对象、多任务输出数组）
  return result.length === 1 ? result[0] : result
}
