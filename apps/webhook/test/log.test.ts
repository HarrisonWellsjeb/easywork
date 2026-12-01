import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { createLog } from '../src/util/log'

test('createLog 返回带 info/warn/error 的对象', () => {
  const log = createLog()
  assert.equal(typeof log.info, 'function')
  assert.equal(typeof log.warn, 'function')
  assert.equal(typeof log.error, 'function')
})

test('info 输出 JSON 行且含 level 与 msg', () => {
  const lines: string[] = []
  const log = createLog({ write: (s) => lines.push(s) })
  log.info('合并完成', { tbId: 'LTNQ-1' })
  const obj = JSON.parse(lines[0])
  assert.equal(obj.level, 'info')
  assert.equal(obj.msg, '合并完成')
  assert.equal(obj.tbId, 'LTNQ-1')
})

test('warn/error 使用对应 level', () => {
  const lines: string[] = []
  const log = createLog({ write: (s) => lines.push(s) })
  log.warn('可疑', {})
  log.error('失败', { reason: 'x' })
  assert.equal(JSON.parse(lines[0]).level, 'warn')
  assert.equal(JSON.parse(lines[1]).level, 'error')
})
