import type { StatusNames } from '../config'
import type { Logger } from '../util/log'

/** handleMerge 依赖的 teambition 接口子集（与 @easywork/teambition 导出签名一致，便于注入 mock）。 */
export interface TeambitionApi {
  getTaskDetail: (shortIds: string | string[], operatorId?: string) => Promise<unknown>
  searchScenarioFieldConfig: (projectId: string, operatorId?: string) => Promise<unknown>
  listTaskTfs: (taskId: string, operatorId?: string) => Promise<Array<{ id: string; name: string }>>
  updateTaskTfs: (
    taskId: string,
    payload: {
      taskflowstatusId: string
      tfsName?: string
      tfsUpdateNote?: string
    },
    operatorId?: string,
  ) => Promise<unknown>
  addTaskComment: (
    taskId: string,
    payload: { content: string; renderMode?: string },
    operatorId?: string,
  ) => Promise<unknown>
}

interface ExtractedTask {
  taskId: string
  sfcId: string | null
  projectId: string | null
  executorId: string | null
  tfsId: string | null
}

export interface MergeResult {
  total: number
  success: number
  skipped: number
  failed: Array<{ tbId: string; reason: string }>
}

interface ProcessOneResult {
  tbId: string
  ok: boolean
  skipped?: boolean
  reason?: string
}

interface HandleMergeDeps {
  teambition: TeambitionApi
  statusNames: StatusNames
  /** 按 projectId 覆盖的状态名映射，命中项目时覆盖全局 statusNames 的对应字段 */
  statusNamesByProject?: Record<string, StatusNames>
  tfsUpdateNote: string
  mrLink: string
  log?: Logger
}

/**
 * 从 getTaskDetail 原始返回中提取 taskId、sfcId、projectId、executorId、tfsId。
 * 兼容 {result:[...]} 与裸数组两种形态；id/taskId 双兜底。
 */
export const extractTask = (raw: unknown): ExtractedTask | null => {
  let arr: unknown[] | null = null
  if (raw && typeof raw === 'object') {
    const r = raw as { result?: unknown[] }
    if (Array.isArray(r.result)) arr = r.result
    else if (Array.isArray(raw)) arr = raw
  }
  const t = (arr?.[0] ?? null) as Record<string, unknown> | null
  if (!t) return null
  const taskId = (t.taskId as string) || (t.id as string)
  if (!taskId) return null
  return {
    taskId,
    sfcId: (t.sfcId as string) ?? null,
    projectId: (t.projectId as string) ?? null,
    executorId: (t.executorId as string) ?? null,
    tfsId: (t.tfsId as string) ?? null,
  }
}

/**
 * 在场景字段配置列表里按 sfcId 反查 icon。
 * 兼容 {result:[...]} 与裸数组两种形态；_id/id 双兜底。
 */
export const resolveIcon = (sfcId: string, configs: unknown): string | null => {
  let list: unknown[] = []
  if (configs && typeof configs === 'object') {
    const r = configs as { result?: unknown[] }
    list = Array.isArray(r.result) ? r.result : Array.isArray(configs) ? (configs as unknown[]) : []
  }
  const hit = list.find((c) => {
    const item = c as { _id?: string; id?: string }
    return (item._id || item.id) === sfcId
  }) as { icon?: string } | undefined
  return hit ? (hit.icon ?? null) : null
}

/**
 * 在可用流程节点里按名称匹配 taskflowstatusId。
 */
export const resolveNodeId = (
  nodes: Array<{ id: string; name: string }>,
  name: string,
): string | null => {
  const hit = (nodes || []).find((n) => n.name === name)
  return hit ? hit.id : null
}

/**
 * 按任务所属 projectId 选择状态名映射：项目覆盖项 merge 到全局之上，未配置项目回退全局。
 */
export const pickStatusNames = (
  projectId: string | null | undefined,
  statusNames: StatusNames,
  byProject?: Record<string, StatusNames>,
): StatusNames => {
  const override = (projectId && byProject?.[projectId]) || {}
  return { ...statusNames, ...override }
}

/** 目标状态解析模式：按任务类型（合并场景）或固定 blocked 状态（提交 MR 场景）。 */
type TargetMode = { kind: 'byType' } | { kind: 'blocked' }

/**
 * 按解析模式确定目标状态名（byType 还需任务 icon）。
 * - blocked：固定用 effective.blocked（支持项目级覆盖）
 * - byType：bug → defect，task → task
 */
const resolveTargetName = (
  mode: TargetMode,
  icon: string | null | undefined,
  effective: StatusNames,
): string | null => {
  if (mode.kind === 'blocked') return effective.blocked || null
  if (icon === 'bug') return effective.defect || null
  if (icon === 'task') return effective.task || null
  return null
}

/** 解析目标状态名和节点 ID；返回 null 表示无法确定目标状态。 */
const resolveTarget = async (
  task: ExtractedTask,
  tb: TeambitionApi,
  statusNames: StatusNames,
  statusNamesByProject: Record<string, StatusNames> | undefined,
  mode: TargetMode,
): Promise<{
  targetName: string
  nodeId: string
  nodes: Array<{ id: string; name: string }>
} | null> => {
  const op = task.executorId ?? undefined
  const effective = pickStatusNames(task.projectId, statusNames, statusNamesByProject)
  let targetName: string | null
  if (mode.kind === 'blocked') {
    targetName = effective.blocked || null
  } else {
    const configs = await tb.searchScenarioFieldConfig(task.projectId as string, op)
    const icon = resolveIcon(task.sfcId as string, configs)
    targetName = resolveTargetName(mode, icon, effective)
  }
  if (!targetName) return null

  const nodes = await tb.listTaskTfs(task.taskId, op)
  const nodeId = resolveNodeId(nodes, targetName)
  if (!nodeId) return null

  return { targetName, nodeId, nodes }
}

/**
 * 处理单个短编号的自动流转 + 评论；已在目标状态则跳过。
 */
const processOne = async (
  tbId: string,
  tb: TeambitionApi,
  statusNames: StatusNames,
  statusNamesByProject: Record<string, StatusNames> | undefined,
  note: string,
  mrLink: string,
  mode: TargetMode,
): Promise<ProcessOneResult> => {
  try {
    const raw = await tb.getTaskDetail(tbId)
    const task = extractTask(raw)
    if (!task) return { tbId, ok: false, reason: '任务不存在或返回为空' }

    const target = await resolveTarget(task, tb, statusNames, statusNamesByProject, mode)
    if (!target) {
      return { tbId, ok: false, reason: `无法确定目标状态 sfcId=${task.sfcId}` }
    }

    // 任务已在目标状态，跳过
    if (task.tfsId && task.tfsId === target.nodeId) {
      return { tbId, ok: true, skipped: true, reason: '任务已在目标状态，跳过' }
    }

    const op = task.executorId ?? undefined

    // 流转状态
    await tb.updateTaskTfs(
      task.taskId,
      {
        taskflowstatusId: target.nodeId,
        tfsName: target.targetName,
        tfsUpdateNote: note,
      },
      op,
    )

    // 留评论（带真实 MR markdown 链接）
    await tb.addTaskComment(
      task.taskId,
      {
        content: `${mrLink}已合并，任务已自动流转`,
        renderMode: 'markdown',
      },
      op,
    )

    return { tbId, ok: true }
  } catch (e) {
    return { tbId, ok: false, reason: e instanceof Error ? e.message : String(e) }
  }
}

/**
 * MR 合并事件主流程：对所有 ticket 按任务类型流转（bug→已修复未打包 / task→开发完成）+ 留评论。
 * 任务已在目标状态时跳过。
 * @param tbIds 从 commit title 解析出的 Teambition 短编号数组
 * @param deps teambition 接口 + 状态名映射（含可选项目级覆盖） + 流转说明 + MR 链接 + 日志器
 */
export const handleMerge = async (tbIds: string[], deps: HandleMergeDeps): Promise<MergeResult> => {
  return processTickets(tbIds, deps, { kind: 'byType' })
}

/**
 * MR 提交（open/reopen）事件主流程：把关联任务流转到「阻塞」状态 + 留评论。
 * 目标状态名取 statusNames.blocked（支持 statusNamesByProject 按项目覆盖）。
 * @param tbIds 从 MR 标题解析出的 Teambition 短编号数组
 * @param deps 同 handleMerge
 */
export const handleMrOpened = async (
  tbIds: string[],
  deps: HandleMergeDeps,
): Promise<MergeResult> => {
  return processTickets(tbIds, deps, { kind: 'blocked' })
}

/**
 * 通用批量流转：并发 processOne + 汇总结果。
 */
const processTickets = async (
  tbIds: string[],
  deps: HandleMergeDeps,
  mode: TargetMode,
): Promise<MergeResult> => {
  const { teambition, statusNames, statusNamesByProject, tfsUpdateNote, mrLink, log } = deps

  if (tbIds.length === 0) {
    return { total: 0, success: 0, skipped: 0, failed: [] }
  }

  log?.info?.('开始处理事件', {
    count: tbIds.length,
    tbIds,
    mode: mode.kind,
  })

  const results = await Promise.all(
    tbIds.map((id) =>
      processOne(id, teambition, statusNames, statusNamesByProject, tfsUpdateNote, mrLink, mode),
    ),
  )

  const failed = results
    .filter((r) => !r.ok)
    .map(({ tbId, reason }) => ({ tbId, reason: reason ?? '' }))
  return {
    total: tbIds.length,
    success: results.filter((r) => r.ok && !r.skipped).length,
    skipped: results.filter((r) => r.skipped).length,
    failed,
  }
}
