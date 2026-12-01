import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { mkdtempSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createProcessedStore } from '../src/util/processedStore'

const tmpFile = (): string => join(mkdtempSync(join(tmpdir(), 'gw-')), 'processed.json')

test('初始无记录时 has 返回 false', () => {
  const store = createProcessedStore(tmpFile())
  assert.equal(store.has('k1'), false)
})

test('mark 后 has 返回 true', () => {
  const store = createProcessedStore(tmpFile())
  store.mark('k1', { result: { success: 1 } })
  assert.equal(store.has('k1'), true)
})

test('记录持久化到文件（重开 store 仍命中）', () => {
  const f = tmpFile()
  createProcessedStore(f).mark('k1', { x: 1 })
  const store2 = createProcessedStore(f)
  assert.equal(store2.has('k1'), true)
})

test('mark 触发原子写（文件存在且为合法 JSON）', () => {
  const f = tmpFile()
  createProcessedStore(f).mark('k1', { x: 1 })
  assert.equal(existsSync(f), true)
  const obj = JSON.parse(readFileSync(f, 'utf8'))
  assert.equal(obj.k1.x, 1)
})
