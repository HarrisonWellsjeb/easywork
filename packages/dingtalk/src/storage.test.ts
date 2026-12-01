import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { searchDentries, listSpaces, listDentries, getDownloadInfos, fetchFile } from './storage'

beforeEach(() => {
  // mock fetch per test
})

test('searchDentries 正确解析搜索结果', async () => {
  let fetchedUrl = ''
  let fetchedBody = ''
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    fetchedUrl = url
    fetchedBody = init?.body as string
    return {
      ok: true,
      json: async () => ({
        items: [
          { dentryUuid: 'uuid-1', name: 'doc1', type: 'FILE' },
          { dentryUuid: 'uuid-2', name: 'doc2', type: 'FOLDER' },
        ],
      }),
    }
  }) as unknown as typeof globalThis.fetch

  const result = await searchDentries('test', 'corp-tok', 'union-1', 10)
  assert.equal(result.length, 2)
  assert.equal(result[0].dentryUuid, 'uuid-1')
  assert.equal(result[1].name, 'doc2')
  assert.ok(fetchedUrl.includes('/v2.0/storage/dentries/search'))
  assert.ok(fetchedUrl.includes('operatorId=union-1'))
  assert.deepEqual(JSON.parse(fetchedBody), { keyword: 'test', option: { maxResults: 10 } })
})

test('searchDentries 空结果返回空数组', async () => {
  globalThis.fetch = (async () => ({
    ok: true,
    json: async () => ({}),
  })) as unknown as typeof globalThis.fetch

  const result = await searchDentries('nothing', 'corp', 'union')
  assert.deepEqual(result, [])
})

test('searchDentries 失败时抛错', async () => {
  globalThis.fetch = (async () => ({
    ok: false,
    status: 403,
    statusText: 'Forbidden',
    text: async () => 'denied',
  })) as unknown as typeof globalThis.fetch
  await assert.rejects(searchDentries('x', 'y', 'z'), /搜索钉盘文件失败/)
})

test('listSpaces 正确解析空间列表', async () => {
  let fetchedUrl = ''
  globalThis.fetch = (async (url: string) => {
    fetchedUrl = url
    return {
      ok: true,
      json: async () => ({
        spaces: [{ spaceId: 'sid1', spaceName: '空间1', spaceType: 'org' }],
      }),
    }
  }) as unknown as typeof globalThis.fetch

  const result = await listSpaces('corp-tok', 'union-1', 'org', 50)
  assert.equal(result.length, 1)
  assert.equal(result[0].spaceId, 'sid1')
  assert.ok(fetchedUrl.includes('/v1.0/drive/spaces'))
  assert.ok(fetchedUrl.includes('spaceType=org'))
  assert.ok(fetchedUrl.includes('unionId=union-1'))
})

test('listDentries 正确解析文件列表', async () => {
  let fetchedUrl = ''
  globalThis.fetch = (async (url: string) => {
    fetchedUrl = url
    return {
      ok: true,
      json: async () => ({
        dentries: [{ id: 'did1', spaceId: 'sid1', parentId: '0', type: 'FILE', name: 'doc.md' }],
      }),
    }
  }) as unknown as typeof globalThis.fetch

  const result = await listDentries('sid1', '0', 'corp-tok', 'union-1')
  assert.equal(result.length, 1)
  assert.equal(result[0].name, 'doc.md')
  assert.ok(fetchedUrl.includes('/v1.0/storage/spaces/sid1/dentries'))
  assert.ok(fetchedUrl.includes('parentId=0'))
})

test('getDownloadInfos 正确解析下载信息', async () => {
  let fetchedUrl = ''
  globalThis.fetch = (async (url: string, _init?: RequestInit) => {
    fetchedUrl = url
    return {
      ok: true,
      json: async () => ({
        protocol: 'HEADER_SIGNATURE',
        headerSignatureInfo: {
          resourceUrls: ['https://oss.test/file.docx'],
          headers: { Authorization: 'Bearer xxx' },
        },
      }),
    }
  }) as unknown as typeof globalThis.fetch

  const result = await getDownloadInfos('sid1', 'did1', 'corp-tok', 'union-1')
  assert.equal(result.resourceUrl, 'https://oss.test/file.docx')
  assert.deepEqual(result.headers, { Authorization: 'Bearer xxx' })
  assert.ok(fetchedUrl.includes('/v1.0/storage/spaces/sid1/dentries/did1/downloadInfos/query'))
  assert.ok(fetchedUrl.includes('unionId=union-1'))
})

test('getDownloadInfos 失败时抛错', async () => {
  globalThis.fetch = (async () => ({
    ok: false,
    status: 403,
    statusText: 'Forbidden',
    text: async () => 'denied',
  })) as unknown as typeof globalThis.fetch
  await assert.rejects(getDownloadInfos('x', 'y', 'z', 'w'), /获取文件下载信息失败/)
})

test('fetchFile 返回 Buffer', async () => {
  globalThis.fetch = (async () => ({
    ok: true,
    arrayBuffer: async () => new Uint8Array([72, 101, 108, 108, 111]).buffer,
  })) as unknown as typeof globalThis.fetch

  const result = await fetchFile('https://oss.test/file', { Auth: 'x' })
  assert.ok(Buffer.isBuffer(result))
  assert.equal(result.toString(), 'Hello')
})
