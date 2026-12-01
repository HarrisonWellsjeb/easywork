export interface ListOpenMrsDeps {
  /** 注入 GitLab 配置 fetcher（生产用 getGitlabConfig） */
  getGitlabConfig: () => Promise<{ API_BASE: string; TOKEN: string }>
  /** 注入 fetch（测试用）；缺省用全局 fetch */
  fetcher?: (
    input: string,
    init?: { method: string; headers: Record<string, string> },
  ) => Promise<{
    ok: boolean
    status?: number
    statusText?: string
    json: () => Promise<unknown>
    text?: () => Promise<string>
  }>
}

export interface OpenMrRef {
  projectId: string
  mrIid: number
}

/**
 * 列出所有项目的 open MR（scope=all，需 admin token）。
 * @param deps getGitlabConfig + 可选 fetcher 注入
 * @returns [{ projectId, mrIid }, ...]
 */
export const listAllOpenMrs = async (deps: ListOpenMrsDeps): Promise<OpenMrRef[]> => {
  const { API_BASE, TOKEN } = await deps.getGitlabConfig()
  const url = `${API_BASE}/merge_requests?scope=all&state=opened&per_page=100&order_by=updated_at`
  const fetchFn = deps.fetcher ?? fetch
  const res = await fetchFn(url, { method: 'GET', headers: { Authorization: `Bearer ${TOKEN}` } })

  if (!res.ok) {
    const text = res.text ? await res.text() : ''
    throw new Error(`列出 open MR 失败：${res.status} ${res.statusText} - ${text}`)
  }

  const arr = (await res.json()) as Array<{ iid: number; project_id: string | number }>
  return arr.map((mr) => ({
    projectId: String(mr.project_id),
    mrIid: mr.iid,
  }))
}
