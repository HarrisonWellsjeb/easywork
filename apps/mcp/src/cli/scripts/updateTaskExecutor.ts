#!/usr/bin/env node
/**
 * 修改 Teambition 任务/缺陷执行人（原子工具核心函数）。
 * 支持 tbId / taskId 定位任务，executorId 支持 "me"、24 位 userId、成员姓名自动解析或 "" 清空执行人，并在写后回查校验生效。
 */
import {
  getTaskDetail,
  getTaskExecutor,
  getUserToken,
  searchOrgMembers,
  updateTaskExecutor,
  type OrgMember,
  type UpdateTaskExecutorResult,
} from '@easywork/teambition'
import { resolveTaskId } from '../utils/taskId'

/** tb_update_task_executor 工具入参。 */
export interface UpdateTaskExecutorToolOptions {
  /** 可选。任务短编号（如 PROJ-101）；与 taskId 至少提供一个 */
  tbId?: string
  /** 可选。任务长 id（优先于 tbId） */
  taskId?: string
  /**
   * 必填。目标执行人：
   * - "me"：指派给当前登录用户
   * - 24 位 userId：直接指派
   * - 成员姓名（如 "张三"）：自动按企业成员解析（多候选时报错列候选）
   * - ""（空字符串）：清空执行人（设为未指派）
   */
  executorId: string
}

/** 外部依赖集合（用于单元测试注入）。 */
export interface UpdateTaskExecutorDeps {
  getTaskDetail: (shortIds: string | string[]) => Promise<unknown>
  getUserToken: () => { teambition: { userId: string } } | null
  searchOrgMembers: (query: string, opts?: { pageSize?: number }) => Promise<OrgMember[]>
  updateTaskExecutor: (
    taskId: string,
    executorId: string | null,
  ) => Promise<UpdateTaskExecutorResult>
  getTaskExecutor: (taskId: string) => Promise<string | null>
}

const DEFAULT_DEPS: UpdateTaskExecutorDeps = {
  getTaskDetail,
  getUserToken,
  searchOrgMembers,
  updateTaskExecutor,
  getTaskExecutor,
}

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/

/** 成员搜索单页大小：结果达到该上限视为可能截断，不再自动唯一指派（同名候选可能漏在下一页）。 */
const MEMBER_SEARCH_PAGE_SIZE = 50

function formatCandidates(members: OrgMember[]): string {
  return members
    .map((m) => {
      const extra = [m.title, m.email, m.isDisabled === 1 ? '已停用' : ''].filter(Boolean).join('/')
      return extra ? `${m.name}(${m.userId}, ${extra})` : `${m.name}(${m.userId})`
    })
    .join('、')
}

async function resolveExecutor(
  rawInput: string,
  deps: UpdateTaskExecutorDeps,
): Promise<{ executorId: string; executorName?: string }> {
  const trimmed = String(rawInput ?? '').trim()
  if (!trimmed) {
    return { executorId: '' }
  }
  if (trimmed.toLowerCase() === 'me') {
    const token = deps.getUserToken()
    if (!token?.teambition?.userId) {
      throw new Error('未登录：executorId="me" 需要当前登录用户身份，请先调用 tb_login')
    }
    return { executorId: token.teambition.userId }
  }
  if (OBJECT_ID_RE.test(trimmed)) {
    return { executorId: trimmed }
  }

  const members = await deps.searchOrgMembers(trimmed, { pageSize: MEMBER_SEARCH_PAGE_SIZE })
  // 达到单页上限时结果可能被截断，同名候选或许漏在下一页——此时不做唯一候选自动指派，防止误指派
  const truncated = members.length >= MEMBER_SEARCH_PAGE_SIZE
  if (members.length === 0) {
    throw new Error(`未找到匹配成员「${trimmed}」，请核对姓名或直接传 24 位 userId`)
  }

  // 优先精确姓名匹配（并优先未停用成员）
  const exact = members.filter((m) => m.name === trimmed)
  if (exact.length > 0) {
    const activeExact = exact.filter((m) => m.isDisabled !== 1)
    const pool = activeExact.length > 0 ? activeExact : exact
    if (pool.length === 1 && !truncated) {
      return { executorId: pool[0].userId, executorName: pool[0].name }
    }
    throw new Error(
      pool.length > 1
        ? `姓名「${trimmed}」匹配到多个成员${truncated ? '（结果可能被分页截断）' : ''}：${formatCandidates(pool)}——请改传精确 userId`
        : `姓名「${trimmed}」仅命中一个候选，但搜索结果已达单页上限（同名成员可能未返回）：${formatCandidates(pool)}——请改传精确 userId 以避免误指派`,
    )
  }

  const active = members.filter((m) => m.isDisabled !== 1)
  const pool = active.length > 0 ? active : members
  if (pool.length === 1 && !truncated) {
    return { executorId: pool[0].userId, executorName: pool[0].name }
  }
  throw new Error(
    pool.length > 1
      ? `关键字「${trimmed}」匹配到多个成员${truncated ? '（结果可能被分页截断）' : ''}：${formatCandidates(pool)}——请改传精确姓名或 userId`
      : `关键字「${trimmed}」仅命中一个候选，但搜索结果已达单页上限（匹配成员可能未全部返回）：${formatCandidates(pool)}——请改传精确姓名或 userId`,
  )
}

/**
 * 修改 Teambition 任务执行人并回查校验生效。
 * @param options 入参（tbId/taskId 至少一个；executorId 必填，可传 "me"/userId/姓名/""）
 * @param deps 可选依赖注入（测试用）
 */
export async function updateTaskExecutorTool(
  options: UpdateTaskExecutorToolOptions,
  deps: UpdateTaskExecutorDeps = DEFAULT_DEPS,
): Promise<{
  taskId: string
  tbId?: string
  executorId: string | null
  executorName?: string
  updated?: string
  verified: true
}> {
  if (options.executorId === undefined || options.executorId === null) {
    throw new Error('缺少必填参数：executorId（可传 "me"、userId、姓名或 "" 清空执行人）')
  }

  const tbId = options.tbId?.trim() || undefined
  const taskId = await resolveTaskId(options.taskId, tbId, deps.getTaskDetail)
  const { executorId: targetExecutorId, executorName } = await resolveExecutor(
    options.executorId,
    deps,
  )

  console.error(
    `updateTaskExecutor taskId=${taskId} target=${targetExecutorId || '<unassigned>'}${executorName ? `(${executorName})` : ''}`,
  )

  const res = await deps.updateTaskExecutor(taskId, targetExecutorId)
  const verifiedExecutorId = await deps.getTaskExecutor(taskId)
  const expected = targetExecutorId || null

  if (verifiedExecutorId !== expected) {
    throw new Error(
      `修改执行人后回查校验不一致：期望 ${expected ?? '未指派'}，实际 ${verifiedExecutorId ?? '未指派'}`,
    )
  }

  return {
    taskId,
    ...(tbId ? { tbId } : {}),
    executorId: verifiedExecutorId,
    ...(executorName ? { executorName } : {}),
    ...(res.updated ? { updated: res.updated } : {}),
    verified: true,
  }
}
