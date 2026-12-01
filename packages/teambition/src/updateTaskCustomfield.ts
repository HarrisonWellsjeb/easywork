import { request } from './request'

export interface CustomFieldValue {
  /** 字段值渲染内容 */
  title: string
  /** 富文本 token（由 createRtfToken 生成）；非富文本字段可省略 */
  metaString?: string
}

/**
 * 更新任务的自定义字段值。
 * 富文本(rtf)类型字段，value[].metaString 需传入由 createRtfToken 生成的 rtfValueToken。
 * @param taskId 任务 ID
 * @param customfieldId 自定义字段 ID
 * @param value 字段值集合
 */
export const updateTaskCustomfield = async (
  taskId: string,
  customfieldId: string,
  value: CustomFieldValue[],
): Promise<unknown> => {
  if (!taskId) {
    throw new Error('taskId 不能为空')
  }
  if (!customfieldId) {
    throw new Error('customfieldId 不能为空')
  }
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error('value 不能为空')
  }

  return request(`/v3/task/${taskId}/customfield/${customfieldId}/update`, {
    method: 'POST',
    body: { value },
  })
}
