import { request } from './request'
import type { TbTestcase } from './testcaseTypes'

/** Open API 原始用例字段。 */
interface RawTestcase {
  id: string
  title: string
  priority: number
  precondition?: string
  steps?: Array<{ desc: string; expected: string }>
  isDone?: boolean
  testplanId?: string
  commongroup?: { _id?: string; name?: string; ancestorIds?: string[] }
}

/** Open API 分页响应。 */
interface PaginatedResult<T> {
  code: number
  nextPageToken?: string
  result?: T[]
}

/** 分组信息。 */
interface Commongroup {
  id: string
  name: string
  ancestorIds: string[]
}

/**
 * 获取测试计划的分组列表，构建 id→name 映射。
 */
async function getGroupMap(
  projectId: string,
  testplanId: string,
  operatorId?: string,
): Promise<Map<string, Commongroup>> {
  const res = await request<PaginatedResult<Commongroup>>(
    `/v3/project/${projectId}/testplan/${testplanId}/commongroup`,
    { operatorId },
  )
  const map = new Map<string, Commongroup>()
  for (const g of res.result ?? []) {
    map.set(g.id, g)
  }
  return map
}

/** 根据 commongroup 的 ancestorIds 链 + 分组 map，解析出完整路径。 */
function resolveModule(
  raw: RawTestcase,
  groupMap: Map<string, Commongroup>,
): { module: string; group: string; groupPath: string[]; groupIds: string[] } {
  const cg = raw.commongroup
  if (!cg) return { module: '未分组', group: '', groupPath: ['未分组'], groupIds: [] }

  const pathNames: string[] = []
  const pathIds: string[] = []
  const ancestors = cg.ancestorIds ?? []

  for (const aid of ancestors) {
    const g = groupMap.get(aid)
    if (g?.name) {
      pathNames.push(g.name)
      pathIds.push(g.id)
    }
  }

  const directId = cg._id || ''
  const directName = cg.name || groupMap.get(directId)?.name || ''
  if (directName && !pathNames.includes(directName)) {
    pathNames.push(directName)
  }
  if (directId && !pathIds.includes(directId)) {
    pathIds.push(directId)
  }

  if (pathNames.length === 0) pathNames.push('未分组')

  return {
    module: directName || pathNames[pathNames.length - 1],
    group: pathNames[0] || '',
    groupPath: pathNames,
    groupIds: pathIds,
  }
}

/**
 * 查询测试计划下的全部测试用例（自动分页）。
 * 同时拉取分组列表，为每条用例填充 module/group 字段。
 * @param projectId 项目 ID
 * @param testplanId 测试计划 ID
 * @param operatorId 操作人（可选，覆盖默认）
 * @returns 精简后的 TbTestcase[]
 */
export async function getTestcases(
  projectId: string,
  testplanId: string,
  operatorId?: string,
): Promise<TbTestcase[]> {
  // 并行拉取用例 + 分组映射
  const groupMapPromise = getGroupMap(projectId, testplanId, operatorId)

  const all: RawTestcase[] = []
  let pageToken = ''

  for (let i = 0; i < 20; i++) {
    let path = `/v3/project/${projectId}/testcase/query?testplanId=${testplanId}&pageSize=100`
    if (pageToken) path += `&pageToken=${pageToken}`

    const res = await request<PaginatedResult<RawTestcase>>(path, { operatorId })
    if (res.code !== 200 || !res.result) break

    all.push(...res.result)
    pageToken = res.nextPageToken ?? ''
    if (!pageToken) break
  }

  const groupMap = await groupMapPromise

  return all.map((raw) => {
    const { module, group, groupPath, groupIds } = resolveModule(raw, groupMap)
    return {
      id: raw.id,
      title: raw.title,
      priority:
        raw.priority === 0
          ? ('P0' as const)
          : raw.priority === 1
            ? ('P1' as const)
            : ('P2' as const),
      module,
      group,
      groupPath,
      groupIds,
      precondition: raw.precondition ?? '',
      steps: (raw.steps ?? []).map((s) => ({ desc: s.desc ?? '', expected: s.expected ?? '' })),
      status: raw.isDone ? ('done' as const) : ('undone' as const),
    }
  })
}

/** 获取项目的测试计划列表。 */
export async function getTestplans(
  projectId: string,
  operatorId?: string,
): Promise<Array<{ id: string; name: string; dueDate?: string; isSuspended?: boolean }>> {
  const res = await request<
    PaginatedResult<{
      id: string
      name: string
      dueDate?: string
      isSuspended?: boolean
    }>
  >(`/v3/project/${projectId}/testplan`, { operatorId })

  return res.result ?? []
}
