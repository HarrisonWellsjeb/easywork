import { request } from './request'

/**
 * 从 markdown 文本创建富文本 token（rtfValueToken）。
 * token 用于更新任务的富文本自定义字段或备注，需配合 updateTaskCustomfield 提交。
 * @param scope token 使用场景：新任务用 `project:<projectId>`，已有任务更新字段/备注用 `task:<taskId>`
 * @param markdown markdown 格式文本
 * @returns rtfValueToken
 */
export const createRtfToken = async (scope: string, markdown: string): Promise<string> => {
  if (!scope) {
    throw new Error('scope 不能为空')
  }
  if (!markdown) {
    throw new Error('markdown 不能为空')
  }

  const data = await request<{ result?: { rtfValueToken?: string } }>('/v3/rtf/token/create', {
    method: 'POST',
    body: { scope, markdown },
  })
  return data?.result?.rtfValueToken ?? ''
}
