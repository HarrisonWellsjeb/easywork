import { request } from './request'

/**
 * 按 task ID 查任务详情（用 /task/info 端点）。
 * @param taskId 任务 ID（ObjectId 格式，如 ancestorIds 里的值）
 * @returns Teambition 原始响应（结构为 { result: {...} }）
 */
export const getTaskById = async (taskId: string): Promise<unknown> => {
  return request(`/task/info?taskId=${taskId}`)
}
