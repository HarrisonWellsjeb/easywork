import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { mkdtempSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createNotifyState } from '../src/poller/notifyState'

const tmpFile = (): string => join(mkdtempSync(join(tmpdir(), 'poller-')), 'notify-state.json')

const snap = {
  sha: 'sha-abc',
  state: 'opened',
  mergeStatus: 'can_be_merged',
  unresolvedCount: 0,
  lastNotified: 'mergeable' as const,
  lastNotifiedAt: '2026-08-06T00:00:00.000Z',
}

test('初始无快照 get 返回 null', () => {
  const state = createNotifyState(tmpFile())
  assert.equal(state.get('45:1077'), null)
})

test('set 后 get 返回快照', () => {
  const state = createNotifyState(tmpFile())
  state.set('45:1077', snap)
  assert.deepEqual(state.get('45:1077'), snap)
})

test('clear 删除快照', () => {
  const state = createNotifyState(tmpFile())
  state.set('45:1077', snap)
  state.clear('45:1077')
  assert.equal(state.get('45:1077'), null)
})

test('all 返回全部快照', () => {
  const state = createNotifyState(tmpFile())
  state.set('45:1077', snap)
  state.set('41:1', { ...snap, lastNotified: null })
  const all = state.all()
  assert.equal(Object.keys(all).length, 2)
  assert.deepEqual(all['45:1077'], snap)
})

test('set 持久化到文件（重开仍命中）', () => {
  const f = tmpFile()
  createNotifyState(f).set('45:1077', snap)
  const state2 = createNotifyState(f)
  assert.deepEqual(state2.get('45:1077'), snap)
})

test('set 触发原子写（文件存在且为合法 JSON）', () => {
  const f = tmpFile()
  createNotifyState(f).set('45:1077', snap)
  assert.equal(existsSync(f), true)
  const obj = JSON.parse(readFileSync(f, 'utf8'))
  assert.deepEqual(obj['45:1077'], snap)
})
