import type { Mailer } from '../service/mailer'
import type { NotifyState, MrNotifySnapshot } from './notifyState'
import type { UserEmailCache } from '../service/userCache'
import type { Logger } from '../util/log'
import { sendMailWithRetry } from '../service/sendMailWithRetry'
import { renderMergeableMail, renderUnresolvedMail } from '../service/mailTemplate'
import { parseTeambitionIds } from '../webhook/parseTeambitionIds'

export interface MrDetailRef {
  iid: number
  title: string
  state: string
  merge_status: string
  sha: string
  blocking_discussions_resolved: boolean
  has_conflicts: boolean
  web_url: string
  source_branch: string
  target_branch: string
  author: { id: number; name: string; username: string }
  assignees: Array<{ id: number; name: string; username: string }>
}

export interface DiscussionRef {
  notes: Array<{
    resolvable: boolean
    resolved: boolean
    body: string
    web_url?: string
  }>
}

export type PollAction =
  | { action: 'notified-mergeable'; notified: string[] }
  | { action: 'notified-unresolved'; notified: string[] }
  | { action: 'skipped'; reason: string }

export interface PollMrDeps {
  mailer: Mailer
  state: NotifyState
  userCache: UserEmailCache
  log?: Logger
  retryDelays?: number[]
  getMergeRequestDetail: (projectId: string, mrIid: string | number) => Promise<MrDetailRef>
  getMergeRequestDiscussions: (
    projectId: string,
    mrIid: string | number,
  ) => Promise<DiscussionRef[]>
}

export interface PollMrInput {
  projectId: string
  mrIid: number
}

const buildSnapshot = (
  sha: string,
  state: string,
  mergeStatus: string,
  unresolvedCount: number,
  lastNotified: MrNotifySnapshot['lastNotified'],
): MrNotifySnapshot => ({
  sha,
  state,
  mergeStatus,
  unresolvedCount,
  lastNotified,
  lastNotifiedAt: lastNotified ? new Date().toISOString() : null,
})

/**
 * 评估单个 MR 状态并发通知（规则见 spec 第 4 节）。
 * - unresolved=0 && mergeable → mergeable 邮件给 assignees
 * - unresolved 增加 → unresolved 邮件给 author
 * - sha 变化 → 清快照重新评估
 * - 已通知且无变化 → 跳过
 * @param input projectId + mrIid
 * @param deps mailer + state + userCache + fetchers
 */
export const pollMrStatus = async (input: PollMrInput, deps: PollMrDeps): Promise<PollAction> => {
  const { mailer, state, userCache, log } = deps
  const mrKey = `${input.projectId}:${input.mrIid}`

  const mr = await deps.getMergeRequestDetail(input.projectId, input.mrIid)
  if (mr.state !== 'opened') {
    log?.info?.('poll mr skipped: not opened', { mrKey, state: mr.state })
    return { action: 'skipped', reason: `MR state=${mr.state}` }
  }

  const headSha = mr.sha || 'unknown'
  const prev = state.get(mrKey)

  const effectivePrev = prev && prev.sha !== headSha ? null : prev

  // 3. 回查 discussions，计算未解决数
  const discussions = await deps.getMergeRequestDiscussions(input.projectId, input.mrIid)
  let unresolvedCount = 0
  for (const d of discussions) {
    for (const n of d.notes) {
      if (n.resolvable && !n.resolved) unresolvedCount++
    }
  }

  const isMergeable = mr.merge_status === 'can_be_merged'

  const allUserIds = [...mr.assignees.map((a) => a.id), mr.author.id]
  await Promise.all(allUserIds.map((id) => userCache.getEmail(id)))
  const cached = userCache.all()
  const assigneeEmails = mr.assignees
    .filter((a) => a.id !== mr.author.id)
    .map((a) => cached[a.id])
    .filter((e): e is string => typeof e === 'string' && e.length > 0)
  const authorEmail = cached[mr.author.id]

  const tbIds = parseTeambitionIds(mr.title)
  const projectPath = input.projectId

  if (unresolvedCount === 0 && isMergeable) {
    if (effectivePrev?.lastNotified === 'mergeable') {
      log?.info?.('poll mr skipped: already notified mergeable', { mrKey })
      return { action: 'skipped', reason: 'already notified mergeable' }
    }
    if (assigneeEmails.length === 0) {
      state.set(mrKey, buildSnapshot(headSha, mr.state, mr.merge_status, unresolvedCount, null))
      log?.info?.('poll mr skipped: no assignee emails', { mrKey })
      return { action: 'skipped', reason: 'no assignee emails' }
    }
    const { subject, html } = renderMergeableMail({
      mrTitle: mr.title,
      mrIid: mr.iid,
      projectPath,
      sourceBranch: mr.source_branch,
      targetBranch: mr.target_branch,
      authorName: mr.author.name,
      authorUsername: mr.author.username,
      mrUrl: mr.web_url,
      tbIds,
    })
    log?.info?.('poll mr sending mergeable', { mrKey, to: assigneeEmails, subject })
    try {
      await sendMailWithRetry(mailer, { to: assigneeEmails, subject, html }, log, deps.retryDelays)
    } catch (err) {
      log?.error?.('poll mr mergeable mail failed', {
        mrKey,
        error: err instanceof Error ? err.message : String(err),
      })
      state.set(mrKey, buildSnapshot(headSha, mr.state, mr.merge_status, unresolvedCount, null))
      return { action: 'skipped', reason: 'mergeable mail failed' }
    }
    state.set(
      mrKey,
      buildSnapshot(headSha, mr.state, mr.merge_status, unresolvedCount, 'mergeable'),
    )
    return { action: 'notified-mergeable', notified: assigneeEmails }
  }

  if (unresolvedCount > 0 && effectivePrev && unresolvedCount > effectivePrev.unresolvedCount) {
    if (!authorEmail) {
      state.set(mrKey, buildSnapshot(headSha, mr.state, mr.merge_status, unresolvedCount, null))
      log?.info?.('poll mr skipped: no author email', { mrKey })
      return { action: 'skipped', reason: 'no author email' }
    }
    const assigneeNames = mr.assignees.map((a) => `${a.name}（@${a.username}）`).join('、')
    const unresolvedList = discussions.flatMap((d) =>
      d.notes
        .filter((n) => n.resolvable && !n.resolved)
        .map((n) => ({ body: n.body, url: n.web_url || mr.web_url })),
    )
    const { subject, html } = renderUnresolvedMail({
      mrTitle: mr.title,
      mrIid: mr.iid,
      projectPath,
      sourceBranch: mr.source_branch,
      targetBranch: mr.target_branch,
      assigneeNames,
      unresolvedCount,
      discussions: unresolvedList,
      mrUrl: mr.web_url,
      tbIds,
    })
    log?.info?.('poll mr sending unresolved', { mrKey, to: authorEmail, unresolvedCount, subject })
    try {
      await sendMailWithRetry(mailer, { to: [authorEmail], subject, html }, log, deps.retryDelays)
    } catch (err) {
      log?.error?.('poll mr unresolved mail failed', {
        mrKey,
        error: err instanceof Error ? err.message : String(err),
      })
      state.set(mrKey, buildSnapshot(headSha, mr.state, mr.merge_status, unresolvedCount, null))
      return { action: 'skipped', reason: 'unresolved mail failed' }
    }
    state.set(
      mrKey,
      buildSnapshot(headSha, mr.state, mr.merge_status, unresolvedCount, 'unresolved'),
    )
    return { action: 'notified-unresolved', notified: [authorEmail] }
  }

  state.set(
    mrKey,
    buildSnapshot(
      headSha,
      mr.state,
      mr.merge_status,
      unresolvedCount,
      effectivePrev?.lastNotified ?? null,
    ),
  )
  log?.info?.('poll mr skipped: no change', { mrKey, unresolvedCount, isMergeable })
  return { action: 'skipped', reason: 'no change' }
}
