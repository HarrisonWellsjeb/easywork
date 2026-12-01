import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { resolveTargetStatus } from '../src/service/resolveTargetStatus'

const names = { defect: '已修复未打包', task: '开发完成' }

test('bug → 缺陷完成状态', () => {
  assert.equal(resolveTargetStatus('bug', names), '已修复未打包')
})

test('task → 任务完成状态', () => {
  assert.equal(resolveTargetStatus('task', names), '开发完成')
})

test('未知 icon 返回 null', () => {
  assert.equal(resolveTargetStatus('meeting', names), null)
  assert.equal(resolveTargetStatus(undefined, names), null)
})

test('状态名可被配置覆盖', () => {
  assert.equal(resolveTargetStatus('bug', { defect: '已修复', task: '完成' }), '已修复')
})
