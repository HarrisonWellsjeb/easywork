import { getGitlabConfig } from './config'
import type { MergeMember } from './types'

interface GitlabMemberRaw {
  id: number
  name: string
  username: string
  state?: string
  access_level?: number
}

/** 从 Link header 解析 next 页 URL；无下一页返回 null。 */
function parseNextLink(linkHeader: string | null): string | null {
  if (!linkHeader) return null
  // 格式：<url>; rel="next", <url>; rel="first", ...
  for (const part of linkHeader.split(',')) {
    const [seg, relSeg] = part.split(';').map((s) => s.trim())
    if (relSeg?.includes('rel="next"') && seg) {
      return seg.slice(1, -1) // 去掉尖括号
    }
  }
  return null
}

/**
 * 翻页拉取 GitLab 列表接口，跟随 Link header 的 rel="next" 直到取完。
 * @param firstUrl 首页完整 URL（含 query）
 */
async function fetchAllPages(firstUrl: string, token: string): Promise<GitlabMemberRaw[]> {
  const out: GitlabMemberRaw[] = []
  let url: string | null = firstUrl
  while (url) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) {
      throw new Error(`请求失败：${res.status} ${res.statusText} - ${url}`)
    }
    const page = (await res.json()) as GitlabMemberRaw[]
    if (!Array.isArray(page)) break
    out.push(...page)
    url = parseNextLink(res.headers.get('link'))
  }
  return out
}

/**
 * 获取指定项目有合并权限（access_level >= 40）的活跃用户。
 *
 * 同时查询继承成员（/members/all，含从 group 继承）和直接成员（/members，仅本项目授权），
 * 按 id 去重后过滤。两者任一失败不阻断另一个（容错：直接成员接口偶有权限限制）。
 * 自动翻页（per_page=100 + Link header）确保大组不丢成员。
 * @param projectId GitLab 项目 ID
 * @param opts.config 可选，注入 GitLab 配置（测试用）；默认从 getGitlabConfig 读取
 */
export const getMergeMembers = async (
  projectId: string,
  opts: { config?: { API_BASE: string; TOKEN: string } } = {},
): Promise<MergeMember[]> => {
  const { API_BASE, TOKEN } = opts.config ?? (await getGitlabConfig())
  const perPage = 100
  const allUrl = `${API_BASE}/projects/${projectId}/members/all?per_page=${perPage}`
  const directUrl = `${API_BASE}/projects/${projectId}/members?per_page=${perPage}`

  // 并发请求两个端点；任一失败返回空数组（不阻断另一个）
  const [allRes, directRes] = await Promise.allSettled([
    fetchAllPages(allUrl, TOKEN),
    fetchAllPages(directUrl, TOKEN),
  ])
  const allMembers = allRes.status === 'fulfilled' ? allRes.value : []
  const directMembers = directRes.status === 'fulfilled' ? directRes.value : []

  // 两个端点都失败才报错
  if (allRes.status === 'rejected' && directRes.status === 'rejected') {
    throw new Error(
      `查询成员失败：/members/all 与 /members 均错误。` +
        `/members/all：${(allRes.reason as Error).message}；` +
        `/members：${(directRes.reason as Error).message}`,
    )
  }

  // 按 id 去重合并（直接成员优先，因其 access_level 更精确反映本项目授权）
  const byId = new Map<number, GitlabMemberRaw>()
  for (const m of directMembers) byId.set(m.id, m)
  for (const m of allMembers) {
    if (!byId.has(m.id)) byId.set(m.id, m)
  }

  return Array.from(byId.values())
    .filter((u) => u.state === 'active' && (u.access_level ?? 0) >= 40)
    .map(({ id, name, username }) => ({ id, name, username }))
}
