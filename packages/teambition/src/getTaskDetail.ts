import { request } from './request'

/**
 * 按短编号查任务详情。
 * @param shortIds 任务短编号，支持单个字符串或数组（多个以英文逗号拼接，如 LTNQ-19995,LTNQ-19996）
 * @returns Teambition 原始响应（结构为 { result: [...] } 或裸数组，由调用方按需 cast）
 */
export const getTaskDetail = async (
  shortIds: string | string[],
  operatorId?: string,
): Promise<unknown> => {
  const ids = Array.isArray(shortIds) ? shortIds : [shortIds]
  if (ids.length === 0) {
    throw new Error('shortIds 不能为空')
  }

  return request(`/v3/task/query?shortIds=${ids.join(',')}`, { operatorId })
}
