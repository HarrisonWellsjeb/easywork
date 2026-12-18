#!/usr/bin/env node
/**
 * TQL 查询项目任务列表（CLI 调试入口 + 核心函数）。
 * 用法: node queryTasks.js --project-id <projectId> [--q 'sprintId = xxx AND isDone = false'] [--only-mine] [--short-id-prefix LTNQ]
 */
import {
  queryProjectTasks,
  queryProjects,
  searchScenarioFieldConfig,
  getUserToken,
  type TbProjectTask,
} from '@easywork/teambition'
import { extractItems } from '../utils/extractItems'

/** queryTasks 工具 options。 */
export interface QueryTasksOptions {
  /** 必填。项目 ID（tb_list_my_projects / tb_get_task 返回的 projectId） */
  projectId: string
  /** 可选。TQL 查询语句（缺省返回项目全部任务） */
  q?: string
  /** 可选。为 true 时自动追加当前登录用户的执行人过滤（executorId = 我） */
  onlyMine?: boolean
  /** 可选。任务短编号字母前缀（如 LTNQ）；缺省自动查项目 uniqueIdPrefix，查不到则返回不含 tbId */
  shortIdPrefix?: string
}

/** 任务类型精简项。 */
export interface SfcTypeItem {
  id: string
  name: string
}

/** 任务列表项：在包层精简任务上补 tbId / sfcName。 */
export interface TaskListItem extends TbProjectTask {
  tbId?: string
  sfcName?: string
}

/** 短编号前缀合法性：纯字母（webhook 侧按 [A-Z]{4}-\d+ 识别短编号）。 */
const PREFIX_RE = /^[A-Za-z]+$/

/**
 * 组装任务短编号：前缀大写 + '-' + uniqueId（如 LTNQ-19995）。
 * @throws 前缀含非字母字符
 */
export function composeShortId(prefix: string, uniqueId: string): string {
  const p = String(prefix ?? '')
    .trim()
    .toUpperCase()
  if (!PREFIX_RE.test(p)) {
    throw new Error(
      `shortIdPrefix 非法：「${prefix}」——应为纯字母（本项目任一短编号的前缀，如 LTNQ）`,
    )
  }
  return `${p}-${uniqueId}`
}

/**
 * 组装 TQL：onlyMine 时在用户语句上追加当前执行人过滤。
 * 注意不加括号分组（TQL 未定义优先级），含 OR 的 q 与执行人过滤组合时由调用方自行保证语义。
 * @param q 用户 TQL 语句（可选）
 * @param mineExecutorId 当前登录用户 userId（可选）
 */
export function buildTql(q: string | undefined, mineExecutorId?: string): string {
  const base = String(q ?? '').trim()
  if (!mineExecutorId) return base
  return base ? `${base} AND executorId = ${mineExecutorId}` : `executorId = ${mineExecutorId}`
}

/** 从 scenariofieldconfig 原始返回提取任务类型清单（_id/id 双兜底，缺 name 丢弃）。 */
export function pickSfcTypes(raw: unknown): SfcTypeItem[] {
  const out: SfcTypeItem[] = []
  for (const s of extractItems(raw)) {
    const id = s.id !== undefined ? String(s.id) : s._id !== undefined ? String(s._id) : ''
    const name = s.name !== undefined ? String(s.name) : ''
    if (id && name) out.push({ id, name })
  }
  return out
}

/**
 * 把包层精简任务映射为返回项（按需补 tbId 与 sfcName）。
 * @param task 包层精简任务
 * @param sfcNameMap sfcId → 任务类型名
 * @param shortIdPrefix 可选，项目短编号前缀
 */
export function mapTaskItem(
  task: TbProjectTask,
  sfcNameMap: Record<string, string>,
  shortIdPrefix?: string,
): TaskListItem {
  const item: TaskListItem = { ...task }
  if (shortIdPrefix && task.uniqueId) item.tbId = composeShortId(shortIdPrefix, task.uniqueId)
  if (task.sfcId && sfcNameMap[task.sfcId]) item.sfcName = sfcNameMap[task.sfcId]
  return item
}

/**
 * 解析短编号前缀：显式传参优先（校验合法性），否则查项目 uniqueIdPrefix，失败静默降级（返回不含 tbId）。
 */
async function resolveShortIdPrefix(
  projectId: string,
  explicit?: string,
): Promise<string | undefined> {
  if (explicit) return composeShortId(explicit, '0').split('-')[0]
  try {
    const [proj] = await queryProjects({ projectIds: [projectId] })
    const prefix = proj?.uniqueIdPrefix?.trim()
    return prefix ? composeShortId(prefix, '0').split('-')[0] : undefined
  } catch (err) {
    console.error(
      `自动获取项目短编号前缀失败（返回将不含 tbId，可显式传 shortIdPrefix）：${err instanceof Error ? err.message : err}`,
    )
    return undefined
  }
}

/**
 * TQL 查询项目任务核心函数：拉全量任务 + 项目任务类型清单，按需组装短编号与执行人过滤。
 * 原子工具：查询后直接返回数据，不落盘。
 * @param options.projectId 必填，项目 ID
 * @param options.q 可选，TQL 语句
 * @param options.onlyMine 可选，只查当前登录用户执行的任务
 * @param options.shortIdPrefix 可选，短编号前缀（缺省自动查项目前缀）
 * @returns { totalSize, truncated, sfcTypes, tasks }
 */
export async function queryTasksTool(options: QueryTasksOptions): Promise<unknown> {
  const { projectId: projectIdRaw, q, onlyMine, shortIdPrefix } = options
  const projectId = String(projectIdRaw ?? '').trim()
  if (!projectId) throw new Error('缺少必填参数：projectId')

  const token = onlyMine ? getUserToken() : null
  if (onlyMine && !token) {
    throw new Error('未登录：onlyMine 需要当前登录用户身份，请先调用 tb_login')
  }

  const tql = buildTql(q, token?.teambition.userId)
  console.error(`queryTasks projectId : ${projectId} q : ${tql || '(全部)'}`)
  const { tasks, totalSize, truncated } = await queryProjectTasks(projectId, {
    q: tql || undefined,
  })

  // 项目任务类型清单：既作 sfcId → sfcName 映射，也整表返回（供下一次 TQL 的 sfcId 过滤取值）
  const sfcTypes = pickSfcTypes(await searchScenarioFieldConfig(projectId))
  const sfcNameMap: Record<string, string> = {}
  for (const t of sfcTypes) sfcNameMap[t.id] = t.name

  const prefix = await resolveShortIdPrefix(projectId, shortIdPrefix)
  const list = tasks.map((t) => mapTaskItem(t, sfcNameMap, prefix))
  console.error(`命中任务 : ${list.length}`)
  return { totalSize, truncated, sfcTypes, tasks: list }
}
