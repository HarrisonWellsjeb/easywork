import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { isMergeEvent } from '../src/webhook/isMergeEvent'

const mr = (attrs: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  object_kind: 'merge_request',
  object_attributes: attrs,
  ...extra,
})

test('MR 合并事件返回 true', () => {
  assert.equal(isMergeEvent(mr({ action: 'merge', state: 'merged', title: '[LTNQ-1] x' })), true)
})

test('open 事件返回 false', () => {
  assert.equal(isMergeEvent(mr({ action: 'open', state: 'opened' })), false)
})

test('close 事件返回 false', () => {
  assert.equal(isMergeEvent(mr({ action: 'close', state: 'closed' })), false)
})

test('action=merge 但 state 非 merged 返回 false', () => {
  assert.equal(isMergeEvent(mr({ action: 'merge', state: 'opened' })), false)
})

test('非 merge_request 事件返回 false', () => {
  assert.equal(isMergeEvent({ object_kind: 'push', object_attributes: {} }), false)
})

test('空 payload 返回 false', () => {
  assert.equal(isMergeEvent(null), false)
  assert.equal(isMergeEvent({}), false)
})
