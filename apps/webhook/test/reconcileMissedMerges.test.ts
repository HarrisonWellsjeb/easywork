import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { reconcileMissedMerges } from '../src/poller/reconcileMissedMerges'
import type { MergedMrRef } from '../src/poller/listMergedMrs'

const silentLog = { info() {}, warn() {}, error() {} }

const mergedMr = (
  over: Partial<MergedMrRef> & { projectId: string; mrIid: number },
): MergedMrRef => ({
  mergeCommitSha: 'sha1',
  title: 'LTNQ-1 fix',
  webUrl: 'http://gitlab/mr',
  ...over,
})

test('仅对漏单 MR 调用 processMerge 并写幂等记录', async () => {
  const processedKeys: string[] = []
  const handled: string[] = []
  const result = await reconcileMissedMerges({
    listMerged: async () => [
      mergedMr({ projectId: '45', mrIid: 1836, title: 'LTNQ-23314 fix' }),
      mergedMr({ projectId: '45', mrIid: 1, title: 'no tb id' }),
    ],
    hasProcessed: () => false,
    markProcessed: (key) => processedKeys.push(key),
    processMerge: async (mr) => {
      handled.push(mr.key)
      return { total: 1, success: 1, skipped: 0, pending: 0, failed: [] }
    },
    log: silentLog,
  })
  assert.deepEqual(handled, ['45:1836:sha1'])
  assert.deepEqual(processedKeys, ['45:1836:sha1'])
  assert.equal(result.missed, 1)
  assert.equal(result.processed, 1)
  assert.equal(result.failed, 0)
})

test('已处理的 MR 不重复处理', async () => {
  const handled: string[] = []
  const result = await reconcileMissedMerges({
    listMerged: async () => [mergedMr({ projectId: '45', mrIid: 1836 })],
    hasProcessed: () => true,
    markProcessed: () => {},
    processMerge: async (mr) => {
      handled.push(mr.key)
      return { total: 1, success: 1, skipped: 0, pending: 0, failed: [] }
    },
    log: silentLog,
  })
  assert.equal(handled.length, 0)
  assert.equal(result.missed, 0)
})

test('单个 MR 处理失败不中断其他 MR', async () => {
  const handled: string[] = []
  const result = await reconcileMissedMerges({
    listMerged: async () => [
      mergedMr({ projectId: '45', mrIid: 1, title: 'LTNQ-1' }),
      mergedMr({ projectId: '45', mrIid: 2, title: 'LTNQ-2' }),
    ],
    hasProcessed: () => false,
    markProcessed: () => {},
    processMerge: async (mr) => {
      if (mr.mrIid === 1) throw new Error('TB 挂了')
      handled.push(mr.key)
      return { total: 1, success: 1, skipped: 0, pending: 0, failed: [] }
    },
    log: silentLog,
  })
  assert.equal(handled.length, 1)
  assert.equal(result.failed, 1)
  assert.equal(result.failures.length, 1)
})

test('listMerged 抛错时向上抛出（由调用方 catch 记日志）', async () => {
  await assert.rejects(
    () =>
      reconcileMissedMerges({
        listMerged: async () => {
          throw new Error('GitLab 不可用')
        },
        hasProcessed: () => false,
        markProcessed: () => {},
        processMerge: async () => ({ total: 0, success: 0, skipped: 0, pending: 0, failed: [] }),
        log: silentLog,
      }),
    /GitLab 不可用/,
  )
})
