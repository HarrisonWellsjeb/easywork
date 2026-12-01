import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pollMrStatus } from '../src/poller/pollMrStatus'
import { createNotifyState } from '../src/poller/notifyState'
import type { Mailer, SendMailOptions } from '../src/service/mailer'
import type { MrNotifySnapshot } from '../src/poller/notifyState'

const silentLog = { info() {}, warn() {}, error() {} }

const mkdtemp = (): string => join(mkdtempSync(join(tmpdir(), 'pollmr-')), 'notify-state.json')

const capMailer = (cap: { opts?: SendMailOptions }): Mailer => ({
  sendMail: async (opts) => {
    cap.opts = opts
  },
})

interface DetailOpts {
  mergeStatus?: string
  sha?: string
  unresolvedCount?: number
}

const makeDeps = (
  cap: { opts?: SendMailOptions },
  detail: DetailOpts,
  snapshot: MrNotifySnapshot | null,
  overrides: {
    failMail?: boolean
    assigneeId?: number
    authorId?: number
  } = {},
) => {
  const state = createNotifyState(mkdtemp())
  if (snapshot) state.set('45:1077', snapshot)
  const unresolved = detail.unresolvedCount ?? 0
  const discussions =
    unresolved > 0
      ? Array.from({ length: unresolved }, (_, i) => ({
          id: `d${i}`,
          individual_note: false,
          notes: [{ resolvable: true, resolved: false, body: `问题${i}`, web_url: 'http://x' }],
        }))
      : []
  const authorId = overrides.authorId ?? 19
  const assigneeId = overrides.assigneeId ?? 2
  const mailer: Mailer = capMailer(cap)
  if (overrides.failMail) {
    mailer.sendMail = async () => {
      throw new Error('SMTP down')
    }
  }
  return {
    deps: {
      mailer,
      state,
      userCache: {
        getEmail: async (id: number) =>
          id === 2 ? 'ling.zhong@yunqutech.com' : 'jie.bao@yunqutech.com',
        all: () => ({
          [assigneeId]: 'ling.zhong@yunqutech.com',
          [authorId]: 'jie.bao@yunqutech.com',
        }),
      },
      log: silentLog,
      retryDelays: [1, 1, 1],
      getMergeRequestDetail: async () => ({
        iid: 1077,
        title: '数据源 LTQ-100',
        state: 'opened',
        merge_status: detail.mergeStatus ?? 'can_be_merged',
        sha: detail.sha ?? 'sha-abc',
        blocking_discussions_resolved: unresolved === 0,
        has_conflicts: false,
        web_url: 'http://gitlab/p/-/merge_requests/1077',
        source_branch: 'dev',
        target_branch: 'main',
        author: { id: authorId, name: '鲍杰', username: 'jie.bao' },
        assignees: [{ id: assigneeId, name: '钟大灵', username: 'ling.zhong' }],
      }),
      getMergeRequestDiscussions: async () => discussions,
    },
    state,
  }
}

test('首次见到 + mergeable + resolved → 发 mergeable 邮件给 assignees', async () => {
  const cap: { opts?: SendMailOptions } = {}
  const { deps } = makeDeps(cap, { mergeStatus: 'can_be_merged', unresolvedCount: 0 }, null)
  const result = await pollMrStatus({ projectId: '45', mrIid: 1077 }, deps)
  assert.equal(result.action, 'notified-mergeable')
  assert.deepEqual(result.notified, ['ling.zhong@yunqutech.com'])
  assert.equal(cap.opts?.subject, 'MR 待合并，急急急!!!')
  assert.deepEqual(cap.opts?.to, ['ling.zhong@yunqutech.com'])
})

test('首次见到 + unresolved>0 → 只初始化快照，不发邮件', async () => {
  const cap: { opts?: SendMailOptions } = {}
  const { deps, state } = makeDeps(cap, { mergeStatus: 'can_be_merged', unresolvedCount: 1 }, null)
  const result = await pollMrStatus({ projectId: '45', mrIid: 1077 }, deps)
  assert.equal(result.action, 'skipped')
  assert.equal(cap.opts, undefined)
  const snap = state.get('45:1077')
  assert.equal(snap?.unresolvedCount, 1)
})

test('unresolved 1→0 + mergeable → 发 mergeable 邮件', async () => {
  const cap: { opts?: SendMailOptions } = {}
  const prev: MrNotifySnapshot = {
    sha: 'sha-abc',
    state: 'opened',
    mergeStatus: 'can_be_merged',
    unresolvedCount: 1,
    lastNotified: null,
    lastNotifiedAt: null,
  }
  const { deps } = makeDeps(cap, { mergeStatus: 'can_be_merged', unresolvedCount: 0 }, prev)
  const result = await pollMrStatus({ projectId: '45', mrIid: 1077 }, deps)
  assert.equal(result.action, 'notified-mergeable')
  assert.equal(cap.opts?.subject, 'MR 待合并，急急急!!!')
})

test('unresolved 0→1（增加）→ 发 unresolved 邮件给 author', async () => {
  const cap: { opts?: SendMailOptions } = {}
  const prev: MrNotifySnapshot = {
    sha: 'sha-abc',
    state: 'opened',
    mergeStatus: 'cannot_be_merged',
    unresolvedCount: 0,
    lastNotified: null,
    lastNotifiedAt: null,
  }
  const { deps } = makeDeps(cap, { mergeStatus: 'cannot_be_merged', unresolvedCount: 1 }, prev)
  const result = await pollMrStatus({ projectId: '45', mrIid: 1077 }, deps)
  assert.equal(result.action, 'notified-unresolved')
  assert.deepEqual(result.notified, ['jie.bao@yunqutech.com'])
  assert.equal(cap.opts?.subject, '您的 MR 有未解决的 threads，请及时处理')
})

test('unresolved=0 + mergeable + 已通知 + sha 不变 → 跳过', async () => {
  const cap: { opts?: SendMailOptions } = {}
  const prev: MrNotifySnapshot = {
    sha: 'sha-abc',
    state: 'opened',
    mergeStatus: 'can_be_merged',
    unresolvedCount: 0,
    lastNotified: 'mergeable',
    lastNotifiedAt: '2026-08-06T00:00:00.000Z',
  }
  const { deps } = makeDeps(cap, { mergeStatus: 'can_be_merged', unresolvedCount: 0 }, prev)
  const result = await pollMrStatus({ projectId: '45', mrIid: 1077 }, deps)
  assert.equal(result.action, 'skipped')
  assert.equal(cap.opts, undefined)
})

test('unresolved=0 + !mergeable → 不发任何邮件（修复原 bug）', async () => {
  const cap: { opts?: SendMailOptions } = {}
  const prev: MrNotifySnapshot = {
    sha: 'sha-abc',
    state: 'opened',
    mergeStatus: 'unchecked',
    unresolvedCount: 0,
    lastNotified: null,
    lastNotifiedAt: null,
  }
  const { deps } = makeDeps(cap, { mergeStatus: 'unchecked', unresolvedCount: 0 }, prev)
  const result = await pollMrStatus({ projectId: '45', mrIid: 1077 }, deps)
  assert.equal(result.action, 'skipped')
  assert.equal(cap.opts, undefined)
})

test('sha 变化（新 push）→ 清快照重新评估 + 发 mergeable', async () => {
  const cap: { opts?: SendMailOptions } = {}
  const prev: MrNotifySnapshot = {
    sha: 'sha-old',
    state: 'opened',
    mergeStatus: 'can_be_merged',
    unresolvedCount: 0,
    lastNotified: 'mergeable',
    lastNotifiedAt: '2026-08-05T00:00:00.000Z',
  }
  const { deps } = makeDeps(
    cap,
    { mergeStatus: 'can_be_merged', sha: 'sha-new', unresolvedCount: 0 },
    prev,
  )
  const result = await pollMrStatus({ projectId: '45', mrIid: 1077 }, deps)
  assert.equal(result.action, 'notified-mergeable')
})

test('unresolved 未增加且 >0 → 不发 unresolved 邮件', async () => {
  const cap: { opts?: SendMailOptions } = {}
  const prev: MrNotifySnapshot = {
    sha: 'sha-abc',
    state: 'opened',
    mergeStatus: 'cannot_be_merged',
    unresolvedCount: 2,
    lastNotified: null,
    lastNotifiedAt: null,
  }
  const { deps } = makeDeps(cap, { mergeStatus: 'cannot_be_merged', unresolvedCount: 2 }, prev)
  const result = await pollMrStatus({ projectId: '45', mrIid: 1077 }, deps)
  assert.equal(result.action, 'skipped')
  assert.equal(cap.opts, undefined)
})

test('MR 已合并 → 跳过', async () => {
  const cap: { opts?: SendMailOptions } = {}
  const prev: MrNotifySnapshot = {
    sha: 'sha-abc',
    state: 'opened',
    mergeStatus: 'can_be_merged',
    unresolvedCount: 0,
    lastNotified: 'mergeable',
    lastNotifiedAt: '2026-08-06T00:00:00.000Z',
  }
  const { deps } = makeDeps(cap, { mergeStatus: 'can_be_merged', unresolvedCount: 0 }, prev)
  deps.getMergeRequestDetail = async () => ({
    iid: 1077,
    title: 'x',
    state: 'merged',
    merge_status: 'can_be_merged',
    sha: 'sha-abc',
    blocking_discussions_resolved: true,
    has_conflicts: false,
    web_url: 'http://x',
    source_branch: 'a',
    target_branch: 'b',
    author: { id: 19, name: '鲍杰', username: 'jie.bao' },
    assignees: [{ id: 2, name: '钟大灵', username: 'ling.zhong' }],
  })
  const result = await pollMrStatus({ projectId: '45', mrIid: 1077 }, deps)
  assert.equal(result.action, 'skipped')
  assert.equal(cap.opts, undefined)
})

test('邮件发送失败 → 快照不更新（lastNotified 不变）', async () => {
  const cap: { opts?: SendMailOptions } = {}
  const prev: MrNotifySnapshot = {
    sha: 'sha-abc',
    state: 'opened',
    mergeStatus: 'cannot_be_merged',
    unresolvedCount: 1,
    lastNotified: null,
    lastNotifiedAt: null,
  }
  const { deps, state } = makeDeps(
    cap,
    { mergeStatus: 'cannot_be_merged', unresolvedCount: 2 },
    prev,
    {
      failMail: true,
    },
  )
  await pollMrStatus({ projectId: '45', mrIid: 1077 }, deps)
  const snap = state.get('45:1077')
  assert.equal(snap?.lastNotified, null)
})
