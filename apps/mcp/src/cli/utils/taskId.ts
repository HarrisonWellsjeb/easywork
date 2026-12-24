/**
 * tbId/taskId → 任务长 id 的公共解析。
 * updateTaskTfs / addTaskComment / linkTestcaseDefect / updateTaskExecutor 共用。
 */

/**
 * 从 getTaskDetail 返回提取 taskId（兼容 {result:[...]} 与裸数组，id/taskId 双兜底）。
 * @param raw getTaskDetail 的原始响应
 * @returns 任务长 id，提取不到时为 null
 */
export function extractTaskId(raw: unknown): string | null {
  let arr: unknown[] | null = null
  if (raw && typeof raw === 'object') {
    const r = raw as { result?: unknown[] }
    if (Array.isArray(r.result)) arr = r.result
    else if (Array.isArray(raw)) arr = raw
  }
  const t = (arr?.[0] ?? null) as Record<string, unknown> | null
  if (!t) return null
  return (t.taskId as string) || (t.id as string) || null
}

/**
 * 解析 taskId：优先直传 taskId，否则按 tbId 短编号实时查询。
 * @param taskIdArg 任务长 id（可选）
 * @param tbId 任务短编号（可选，与 taskIdArg 至少一个）
 * @param getTaskDetailFn 按 shortIds 查询任务详情的函数（全局客户端或 deps 注入）
 * @returns 任务长 id
 */
export async function resolveTaskId(
  taskIdArg: string | undefined,
  tbId: string | undefined,
  getTaskDetailFn: (shortIds: string | string[]) => Promise<unknown>,
): Promise<string> {
  const tid = taskIdArg?.trim()
  if (tid) return tid
  const shortId = tbId?.trim()
  if (!shortId) throw new Error('必须提供 tbId 或 taskId 之一')
  const taskId = extractTaskId(await getTaskDetailFn(shortId))
  if (!taskId) throw new Error(`按短编号 ${shortId} 未查到任务`)
  return taskId
}
