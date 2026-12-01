import { request } from './request'

/** 任务进展状态枚举：1=正常；2=存在风险；3=逾期 */
export const TRACE_STATUS = {
  NORMAL: 1,
  RISK: 2,
  OVERDUE: 3,
} as const

export type TraceStatus = (typeof TRACE_STATUS)[keyof typeof TRACE_STATUS]

export interface AddTaskTracePayload {
  /** 任务进展标题 */
  title: string
  /** 任务进展内容，默认为空 */
  content?: string
  /** 任务进展状态（可用 TRACE_STATUS 常量） */
  status: TraceStatus
}

/**
 * 创建任务进展（trace）。
 * @param taskId 任务 ID
 * @param payload 进展参数
 */
export const addTaskTrace = async (
  taskId: string,
  payload: AddTaskTracePayload,
): Promise<unknown> => {
  if (!taskId) {
    throw new Error('taskId 不能为空')
  }
  if (!payload?.title) {
    throw new Error('title 不能为空')
  }
  const validStatuses: readonly number[] = Object.values(TRACE_STATUS)
  if (!validStatuses.includes(payload.status as number)) {
    throw new Error(`status 非法：${payload.status}，应为 1=正常 / 2=存在风险 / 3=逾期`)
  }

  return request(`/v3/task/${taskId}/trace/create`, {
    method: 'POST',
    body: {
      title: payload.title,
      content: payload.content,
      status: payload.status,
    },
  })
}
