import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { parseTeambitionIds } from '../src/webhook/parseTeambitionIds'

test('单个编号', () => {
  assert.deepEqual(parseTeambitionIds('[LTNQ-1234] 修复登录'), ['LTNQ-1234'])
})

test('多个编号全部返回并去重', () => {
  assert.deepEqual(parseTeambitionIds('[LTNQ-1234][LTNQ-5678] LTNQ-1234'), [
    'LTNQ-1234',
    'LTNQ-5678',
  ])
})

test('保留首次出现顺序', () => {
  assert.deepEqual(parseTeambitionIds('LTNQ-9 LTNQ-1 LTNQ-9'), ['LTNQ-9', 'LTNQ-1'])
})

test('支持任意 4 位大写前缀', () => {
  assert.deepEqual(parseTeambitionIds('[ABCD-42] 新需求'), ['ABCD-42'])
})

test('不匹配 2-3 位短前缀（如 AB-12）', () => {
  assert.deepEqual(parseTeambitionIds('见 AB-12 节'), [])
})

test('无匹配返回空数组', () => {
  assert.deepEqual(parseTeambitionIds('纯文本标题无编号'), [])
})

test('空输入返回空数组', () => {
  assert.deepEqual(parseTeambitionIds(''), [])
  assert.deepEqual(parseTeambitionIds(undefined), [])
})
