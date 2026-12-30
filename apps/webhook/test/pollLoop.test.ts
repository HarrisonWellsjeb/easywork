import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startPollLoop } from '../src/poller/pollLoop'
import { createNotifyState } from '../src/poller/notifyState'

const silentLog = { info() {}, warn() {}, error() {} }
const tmpFile = (): string => join(mkdtempSync(join(tmpdir(), 'poll-')), 'notify-state.json')

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

test('runImmediately：立即执行一次 poll', async () => {
  const state = createNotifyState(tmpFile())
  const polled: Array<{ projectId: string; mrIid: number }> = []
  const handle = startPollLoop({
    state,
    log: silentLog,
    intervalMs: 1000,
    runImmediately: true,
    listOpenMergeRequests: async () => [
      { projectId: '45', mrIid: 1077 },
      { projectId: '220', mrIid: 2 },
    ],
    pollOne: async (input) => {
      polled.push(input)
      return { action: 'skipped', notified: [], reason: 'test' }
    },
  })
  await wait(50)
  handle.stop()
  assert.equal(polled.length, 2)
  assert.deepEqual(polled[0], { projectId: '45', mrIid: 1077 })
})

test('单个 MR pollOne 失败：不影响其他 MR', async () => {
  const state = createNotifyState(tmpFile())
  const results: string[] = []
  const handle = startPollLoop({
    state,
    log: silentLog,
    intervalMs: 1000,
    runImmediately: true,
    listOpenMergeRequests: async () => [
      { projectId: '45', mrIid: 1 },
      { projectId: '46', mrIid: 2 },
      { projectId: '47', mrIid: 3 },
    ],
    pollOne: async (input) => {
      if (input.projectId === '46') throw new Error('boom')
      results.push(`${input.projectId}:${input.mrIid}`)
      return { action: 'skipped', notified: [], reason: 'ok' }
    },
  })
  await wait(50)
  handle.stop()
  assert.deepEqual(results, ['45:1', '47:3'])
})

test('listOpenMergeRequests 失败：跳过本轮不中断', async () => {
  const state = createNotifyState(tmpFile())
  let pollCalls = 0
  const handle = startPollLoop({
    state,
    log: silentLog,
    intervalMs: 50,
    runImmediately: true,
    listOpenMergeRequests: async () => {
      throw new Error('API down')
    },
    pollOne: async () => {
      pollCalls++
      return { action: 'skipped', notified: [], reason: '' }
    },
  })
  await wait(80)
  handle.stop()
  assert.equal(pollCalls, 0)
})

test('周期末清理：open 列表外的 mrKey 被清除', async () => {
  const f = tmpFile()
  const state = createNotifyState(f)
  state.set('99:999', {
    sha: 'x',
    state: 'opened',
    mergeStatus: 'can_be_merged',
    unresolvedCount: 0,
    lastNotified: 'mergeable',
    lastNotifiedAt: '2026-08-06T00:00:00.000Z',
  })
  state.set('45:1077', {
    sha: 'y',
    state: 'opened',
    mergeStatus: 'can_be_merged',
    unresolvedCount: 0,
    lastNotified: 'mergeable',
    lastNotifiedAt: '2026-08-06T00:00:00.000Z',
  })
  const handle = startPollLoop({
    state,
    log: silentLog,
    intervalMs: 1000,
    runImmediately: true,
    listOpenMergeRequests: async () => [{ projectId: '45', mrIid: 1077 }],
    pollOne: async () => ({ action: 'skipped', notified: [], reason: '' }),
  })
  await wait(50)
  handle.stop()
  assert.equal(state.get('99:999'), null)
  assert.notEqual(state.get('45:1077'), null)
})

test('stop 后不再轮询', async () => {
  const state = createNotifyState(tmpFile())
  let count = 0
  const handle = startPollLoop({
    state,
    log: silentLog,
    intervalMs: 30,
    runImmediately: true,
    listOpenMergeRequests: async () => [],
    pollOne: async () => {
      count++
      return { action: 'skipped', notified: [], reason: '' }
    },
  })
  await wait(20)
  handle.stop()
  const countAtStop = count
  await wait(60)
  assert.equal(count, countAtStop)
})

test('reconcilePast：每轮 poll 后调用一次', async () => {
  const state = createNotifyState(tmpFile())
  let reconcileCalls = 0
  const handle = startPollLoop({
    state,
    log: silentLog,
    intervalMs: 1000,
    runImmediately: true,
    listOpenMergeRequests: async () => [{ projectId: '45', mrIid: 1077 }],
    pollOne: async () => ({ action: 'skipped', notified: [], reason: '' }),
    reconcilePast: async () => {
      reconcileCalls++
    },
  })
  await wait(50)
  handle.stop()
  assert.equal(reconcileCalls, 1)
})

test('reconcilePast 抛错：不影响本轮其它逻辑（下一轮照常）', async () => {
  const state = createNotifyState(tmpFile())
  let pollCalls = 0
  let reconcileCalls = 0
  const handle = startPollLoop({
    state,
    log: silentLog,
    intervalMs: 30,
    runImmediately: true,
    listOpenMergeRequests: async () => [{ projectId: '45', mrIid: 1077 }],
    pollOne: async () => {
      pollCalls++
      return { action: 'skipped', notified: [], reason: '' }
    },
    reconcilePast: async () => {
      reconcileCalls++
      throw new Error('reconcile boom')
    },
  })
  await wait(80)
  handle.stop()
  assert.ok(pollCalls >= 2)
  assert.ok(reconcileCalls >= 2)
})
