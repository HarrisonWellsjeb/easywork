import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { listMergedMrs } from '../src/poller/listMergedMrs'

const fakeConfig = () => Promise.resolve({ API_BASE: 'http://gitlab.test/api/v4', TOKEN: 'tok' })

test('返回已合并 MR 的 projectId/iid/merge_commit_sha/title/web_url', async () => {
  const calls: string[] = []
  const mrs = await listMergedMrs('2026-12-29T00:00:00.000Z', {
    getGitLabConfig: fakeConfig,
    fetcher: async (url: string) => {
      calls.push(url)
      return {
        ok: true,
        json: async () => [
          {
            iid: 1836,
            project_id: 45,
            merge_commit_sha: 'abc',
            title: 'LTNQ-23314 fix',
            web_url: 'http://gitlab/mr/1836',
          },
        ],
      }
    },
  })
  assert.deepEqual(mrs, [
    {
      projectId: '45',
      mrIid: 1836,
      mergeCommitSha: 'abc',
      title: 'LTNQ-23314 fix',
      webUrl: 'http://gitlab/mr/1836',
    },
  ])
  assert.match(calls[0], /state=merged/)
  assert.match(calls[0], /scope=all/)
  assert.match(calls[0], /updated_after=2026-12-29T00/)
})

test('API 返回非 ok：抛错含状态码', async () => {
  await assert.rejects(
    () =>
      listMergedMrs('2026-12-29T00:00:00.000Z', {
        getGitLabConfig: fakeConfig,
        fetcher: async () => ({
          ok: false,
          status: 401,
          statusText: 'Unauthorized',
          json: async () => ({}),
          text: async () => 'bad token',
        }),
      }),
    /401/,
  )
})

test('空列表返回 []', async () => {
  const mrs = await listMergedMrs('2026-12-29T00:00:00.000Z', {
    getGitLabConfig: fakeConfig,
    fetcher: async () => ({ ok: true, json: async () => [] }),
  })
  assert.deepEqual(mrs, [])
})

test('第一页满 per_page 时翻第二页', async () => {
  const pages: string[] = []
  const full = Array.from({ length: 100 }, (_, i) => ({
    iid: i + 1,
    project_id: 45,
    merge_commit_sha: `s${i}`,
    title: `LTNQ-${i + 1}`,
    web_url: `http://gitlab/mr/${i + 1}`,
  }))
  const mrs = await listMergedMrs('2026-12-29T00:00:00.000Z', {
    getGitLabConfig: fakeConfig,
    fetcher: async (url: string) => {
      pages.push(url)
      const isPage1 = url.includes('&page=1&')
      return {
        ok: true,
        json: async () => (isPage1 ? full : [{ iid: 101, project_id: 45, title: 'x' }]),
      }
    },
  })
  assert.equal(pages.length, 2)
  assert.equal(mrs.length, 101)
})
