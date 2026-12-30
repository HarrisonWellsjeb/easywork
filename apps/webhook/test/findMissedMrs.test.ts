import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { findMissedMergeMrs, mergeKeyOf } from '../src/poller/findMissedMrs'
import type { MergedMrRef } from '../src/poller/listMergedMrs'

const mr = (over: Partial<MergedMrRef> & { projectId: string; mrIid: number }): MergedMrRef => ({
  mergeCommitSha: 'sha',
  title: 'LTNQ-1 fix',
  webUrl: 'http://gitlab/mr',
  ...over,
})

test('mergeKeyOf 与 webhook 幂等键同构', () => {
  assert.equal(mergeKeyOf({ projectId: '45', mrIid: 1836, mergeCommitSha: 'abc' }), '45:1836:abc')
})

test('未处理且有 TB 短编号的 MR 判为漏单', () => {
  const merged = [mr({ projectId: '45', mrIid: 1836, title: 'LTNQ-23314 修复' })]
  const missed = findMissedMergeMrs(merged, () => false)
  assert.equal(missed.length, 1)
  assert.equal(missed[0].key, '45:1836:sha')
  assert.deepEqual(missed[0].tbIds, ['LTNQ-23314'])
})

test('已处理过的 MR 不判漏单', () => {
  const merged = [mr({ projectId: '45', mrIid: 1836 })]
  const missed = findMissedMergeMrs(merged, () => true)
  assert.equal(missed.length, 0)
})

test('标题解析不出 TB 短编号的 MR 忽略', () => {
  const merged = [mr({ projectId: '45', mrIid: 1, title: 'chore: bump deps' })]
  const missed = findMissedMergeMrs(merged, () => false)
  assert.equal(missed.length, 0)
})

test('标题含多个 TB 短编号全部提取并去重', () => {
  const merged = [mr({ projectId: '45', mrIid: 1811, title: 'OYUZ-1884 OYUZ-2134 OYUZ-1884' })]
  const missed = findMissedMergeMrs(merged, () => false)
  assert.deepEqual(missed[0].tbIds, ['OYUZ-1884', 'OYUZ-2134'])
})
