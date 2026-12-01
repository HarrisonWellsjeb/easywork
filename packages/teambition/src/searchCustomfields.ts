import { request } from './request'

/** 项目自定义字段定义（本插件只关心 id/name/type）。 */
export interface CustomfieldDefinition {
  id: string
  name: string
  type: string
}

/** 搜索选项：cfIds 精确查字段定义，q 按名称过滤。 */
export interface SearchCustomfieldsOptions {
  cfIds?: string[]
  q?: string
}

/**
 * 搜索项目自定义字段定义。
 * GET /v3/project/{projectId}/customfield/search
 * @param projectId 项目 ID
 * @param options 可选过滤（cfIds / q）
 * @param operatorId 查询人 ID（可选）
 * @returns 字段定义列表（仅提取 id/name/type）
 */
export const searchCustomfields = async (
  projectId: string,
  options?: SearchCustomfieldsOptions,
  operatorId?: string,
): Promise<CustomfieldDefinition[]> => {
  if (!projectId) {
    throw new Error('projectId 不能为空')
  }

  const params: string[] = []
  if (options?.cfIds?.length) params.push(`cfIds=${options.cfIds.join(',')}`)
  if (options?.q) params.push(`q=${encodeURIComponent(options.q)}`)
  const query = params.length > 0 ? `?${params.join('&')}` : ''

  const data = await request<{ result?: CustomfieldDefinition[] }>(
    `/v3/project/${projectId}/customfield/search${query}`,
    { operatorId },
  )
  return data?.result?.map((f) => ({ id: f.id, name: f.name, type: f.type })) ?? []
}
