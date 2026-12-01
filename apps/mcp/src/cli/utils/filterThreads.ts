import type { Discussion } from '@easywork/gitlab'

/** 扁平化后的单个 thread（AI 友好结构）。 */
export interface FilteredThread {
  discussion_id: string
  author: { name: string; username: string }
  body: string
  file: string | null
  line: number | null
  resolved: boolean
  created_at: string
  replies: {
    author: { name: string; username: string }
    body: string
    created_at: string
  }[]
}

/**
 * 把原始 GitLab discussions 过滤+扁平化为 AI 友好的 thread 列表。
 * 过滤规则：排除 system 消息；默认排除已 resolved（includeResolved=false）；排除 resolvable=false。
 * @param discussions GitLab API 返回的原始 discussions
 * @param includeResolved 是否保留已 resolved 的 thread
 * @returns 扁平化后的 thread 列表
 */
export const filterUnresolvedThreads = (
  discussions: Discussion[],
  includeResolved: boolean,
): FilteredThread[] => {
  const threads: FilteredThread[] = []

  for (const disc of discussions) {
    const notes = disc.notes
    if (!notes || notes.length === 0) continue

    const firstNote = notes.find((n) => !n.system)
    if (!firstNote) continue

    const resolved = firstNote.resolved
    if (resolved && !includeResolved) continue
    if (!firstNote.resolvable) continue

    const replies = notes
      .filter((n) => !n.system && n.id !== firstNote.id)
      .map((n) => ({
        author: { name: n.author.name, username: n.author.username },
        body: n.body,
        created_at: n.created_at,
      }))

    threads.push({
      discussion_id: disc.id,
      author: { name: firstNote.author.name, username: firstNote.author.username },
      body: firstNote.body,
      file: firstNote.position?.new_path ?? null,
      line: firstNote.position?.new_line ?? null,
      resolved,
      created_at: firstNote.created_at,
      replies,
    })
  }

  return threads
}
