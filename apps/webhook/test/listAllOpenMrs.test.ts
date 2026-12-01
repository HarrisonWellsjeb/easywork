import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { listAllOpenMrs, type ListOpenMrsDeps } from '../src/poller/listAllOpenMrs'

const fakeConfig = () => Promise.resolve({ API_BASE: 'http://gitlab.test/api/v4', TOKEN: 'tok' })

test('返回 open MR 的 projectId + iid 列表', async () => {
  const calls: string[] = []
  const deps: ListOpenMrsDeps = {
    getGitlabConfig: async () => {
      const cfg = await fakeConfig()
      return cfg
    },
    fetcher: async (url: string) => {
      calls.push(url)
      const json = [
        { iid: 1077, project_id: 45 },
        { iid: 2, project_id: 220 },
        { iid: 7, project_id: 171 },
      ]
      return {
        ok: true,
        json: async () => json,
      }
    },
  }
  const mrs = await listAllOpenMrs(deps)
  assert.deepEqual(mrs, [
    { projectId: '45', mrIid: 1077 },
    { projectId: '220', mrIid: 2 },
    { projectId: '171', mrIid: 7 },
  ])
  assert.match(calls[0], /scope=all/)
  assert.match(calls[0], /state=opened/)
})

test('API 返回非 ok：抛错含状态码', async () => {
  const deps: ListOpenMrsDeps = {
    getGitlabConfig: fakeConfig,
    fetcher: async () => ({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: async () => ({}),
      text: async () => 'bad token',
    }),
  }
  await assert.rejects(() => listAllOpenMrs(deps), /401/)
})

test('空列表正常返回 []', async () => {
  const deps: ListOpenMrsDeps = {
    getGitlabConfig: fakeConfig,
    fetcher: async () => ({ ok: true, json: async () => [] }),
  }
  const mrs = await listAllOpenMrs(deps)
  assert.deepEqual(mrs, [])
})
