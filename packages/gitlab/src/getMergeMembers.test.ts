import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { getMergeMembers } from './getMergeMembers'

const TEST_CONFIG = { API_BASE: 'http://gitlab.test/api/v4', TOKEN: 'tok' }

let fetchMock: ReturnType<typeof mock.fn>
let originalFetch: typeof globalThis.fetch

function mockResponse(body: unknown, linkHeader: string | null = null, ok = true, status = 200) {
  return Promise.resolve({
    ok,
    status,
    statusText: ok ? 'OK' : 'ERR',
    headers: new Headers(linkHeader ? { link: linkHeader } : {}),
    json: () => Promise.resolve(body),
  })
}

beforeEach(() => {
  originalFetch = globalThis.fetch
  fetchMock = mock.fn()
  globalThis.fetch = fetchMock as unknown as typeof globalThis.fetch
})

afterEach(() => {
  globalThis.fetch = originalFetch
})

test('合并 /members/all 与 /members，按 id 去重', async () => {
  const all = [
    { id: 1, name: 'A', username: 'a', state: 'active', access_level: 40 },
    { id: 2, name: 'B', username: 'b', state: 'active', access_level: 50 },
    { id: 3, name: 'C', username: 'c', state: 'active', access_level: 40 },
  ]
  const direct = [
    { id: 2, name: 'B改', username: 'b', state: 'active', access_level: 50 },
    { id: 4, name: 'D', username: 'd', state: 'active', access_level: 40 },
  ]
  fetchMock.mock.mockImplementation((input: unknown) => {
    const u = String(input)
    if (u.includes('/members/all')) return mockResponse(all)
    if (u.includes('/members?')) return mockResponse(direct)
    return mockResponse([], null, false, 404)
  })

  const members = await getMergeMembers('proj1', { config: TEST_CONFIG })
  const ids = members.map((m) => m.id).sort()
  assert.deepEqual(ids, [1, 2, 3, 4])
  const m2 = members.find((m) => m.id === 2)
  assert.equal(m2?.name, 'B改')
})

test('过滤 access_level < 40 和非 active 用户', async () => {
  const data = [
    { id: 1, name: 'Dev', username: 'dev', state: 'active', access_level: 30 },
    { id: 2, name: 'Main', username: 'main', state: 'active', access_level: 40 },
    { id: 3, name: 'Block', username: 'blk', state: 'blocked', access_level: 50 },
  ]
  fetchMock.mock.mockImplementation((input: unknown) => {
    const u = String(input)
    if (u.includes('/members/all') || u.includes('/members?')) return mockResponse(data)
    return mockResponse([], null, false, 404)
  })
  const members = await getMergeMembers('proj1', { config: TEST_CONFIG })
  assert.deepEqual(
    members.map((m) => m.id),
    [2],
  )
})

test('自动翻页：跟随 Link rel="next"', async () => {
  const page1 = [{ id: 1, name: 'A', username: 'a', state: 'active', access_level: 40 }]
  const page2 = [{ id: 2, name: 'B', username: 'b', state: 'active', access_level: 40 }]
  fetchMock.mock.mockImplementation((input: unknown) => {
    const u = String(input)
    if (u.includes('/members/all')) {
      if (u.includes('page=2')) return mockResponse(page2)
      return mockResponse(
        page1,
        '<http://gitlab.test/api/v4/projects/proj1/members/all?per_page=100&page=2>; rel="next"',
      )
    }
    if (u.includes('/members?')) return mockResponse([])
    return mockResponse([], null, false, 404)
  })

  const members = await getMergeMembers('proj1', { config: TEST_CONFIG })
  assert.deepEqual(members.map((m) => m.id).sort(), [1, 2])
})

test('一个端点失败，另一个仍返回（容错）', async () => {
  const direct = [{ id: 9, name: 'X', username: 'x', state: 'active', access_level: 40 }]
  fetchMock.mock.mockImplementation((input: unknown) => {
    const u = String(input)
    if (u.includes('/members/all')) return mockResponse([], null, false, 403)
    if (u.includes('/members?')) return mockResponse(direct)
    return mockResponse([], null, false, 404)
  })
  const members = await getMergeMembers('proj1', { config: TEST_CONFIG })
  assert.deepEqual(
    members.map((m) => m.id),
    [9],
  )
})

test('两个端点都失败时抛错', async () => {
  fetchMock.mock.mockImplementation(() => mockResponse([], null, false, 500))
  await assert.rejects(() => getMergeMembers('proj1', { config: TEST_CONFIG }), /查询成员失败/)
})
