export interface ListMergedMrsDeps {
  /** 注入 GitLab 配置 fetcher（生产用 getGitLabConfig） */
  getGitLabConfig: () => Promise<{ API_BASE: string; TOKEN: string }>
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

export interface MergedMrRef {
  projectId: string
  mrIid: number
  mergeCommitSha: string
  title: string
  webUrl: string
}

/**
 * 列出指定时间之后合并的 MR（scope=all，需 admin token，分页取全）。
 * 用于补偿：webhook 送达失败（如服务崩溃窗口）后，启动时补处理漏掉的合并事件。
 * @param since 起始时间（ISO 8601），查询 updated_at >= since 的 merged MR
 * @param deps getGitLabConfig + 可选 fetcher 注入
 * @returns 已合并 MR 列表（含 merge_commit_sha / title / web_url）
 */
export const listMergedMrs = async (
  since: string,
  deps: ListMergedMrsDeps,
): Promise<MergedMrRef[]> => {
  const { API_BASE, TOKEN } = await deps.getGitLabConfig()
  const fetchFn = deps.fetcher ?? fetch
  const headers = { Authorization: `Bearer ${TOKEN}` }
  const perPage = 100
  const result: MergedMrRef[] = []

  for (let page = 1; page <= 20; page++) {
    const url =
      `${API_BASE}/merge_requests?scope=all&state=merged&per_page=${perPage}&page=${page}` +
      `&order_by=updated_at&sort=asc&updated_after=${encodeURIComponent(since)}`
    const res = await fetchFn(url, { method: 'GET', headers })
    if (!res.ok) {
      const text = res.text ? await res.text() : ''
      throw new Error(`列出已合并 MR 失败：${res.status} ${res.statusText} - ${text}`)
    }
    const arr = (await res.json()) as Array<{
      iid: number
      project_id: string | number
      merge_commit_sha?: string
      title?: string
      web_url?: string
    }>
    for (const mr of arr) {
      result.push({
        projectId: String(mr.project_id),
        mrIid: mr.iid,
        mergeCommitSha: mr.merge_commit_sha ?? '',
        title: mr.title ?? '',
        webUrl: mr.web_url ?? '',
      })
    }
    if (arr.length < perPage) break
  }

  return result
}
