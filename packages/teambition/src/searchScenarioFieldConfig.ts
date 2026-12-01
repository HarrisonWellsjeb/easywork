import { request } from './request'

/**
 * 搜索企业任务类型（场景字段配置 scenariofieldconfig）。
 * @param projectId 项目 ID
 */
export const searchScenarioFieldConfig = async (
  projectId: string,
  operatorId?: string,
): Promise<unknown> => {
  if (!projectId) {
    throw new Error('projectId 不能为空')
  }

  return request(`/v3/project/${projectId}/scenariofieldconfig/search`, { operatorId })
}
