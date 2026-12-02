import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getDingtalkUserToken, getCorpAccessToken, resetCache } from './config'

const TMP_HOME = mkdtempSync(join(tmpdir(), 'dt-test-'))
const EASYWORK_DIR = join(TMP_HOME, '.easywork')
const TOKEN_FILE = join(EASYWORK_DIR, 'user-token.json')

beforeEach(() => {
  resetCache()
  process.env.EASYWORK_HOME = EASYWORK_DIR
})

afterEach(() => {
  delete process.env.EASYWORK_HOME
})

test('未登录时抛错', async () => {
  await assert.rejects(getDingtalkUserToken(), /未登录钉钉/)
})

test('token 未过期时直接返回', async () => {
  mkdirSync(EASYWORK_DIR, { recursive: true })
  writeFileSync(
    TOKEN_FILE,
    JSON.stringify({
      brokerUrl: 'http://broker.test',
      dingtalk: {
        accessToken: 'valid-at',
        refreshToken: 'rt',
        expireAt: Date.now() + 9999999,
        unionId: 'uid-123',
      },
    }),
  )
  const result = await getDingtalkUserToken()
  assert.equal(result.accessToken, 'valid-at')
  assert.equal(result.unionId, 'uid-123')
})

test('token 过期时调 broker 刷新', async () => {
  mkdirSync(EASYWORK_DIR, { recursive: true })
  writeFileSync(
    TOKEN_FILE,
    JSON.stringify({
      brokerUrl: 'http://broker.test',
      dingtalk: {
        accessToken: 'old-at',
        refreshToken: 'rt',
        expireAt: Date.now() - 1000,
        unionId: 'uid-123',
      },
    }),
  )
  let fetchedUrl = ''
  globalThis.fetch = (async (url: string) => {
    fetchedUrl = url
    return {
      ok: true,
      json: async () => ({ accessToken: 'new-at', expiresIn: 7200 }),
    }
  }) as unknown as typeof globalThis.fetch

  const result = await getDingtalkUserToken()
  assert.equal(result.accessToken, 'new-at')
  assert.ok(fetchedUrl.includes('/auth/dingtalk/refresh'))

  // 验证写回本地
  const updated = JSON.parse(readFileSync(TOKEN_FILE, 'utf8'))
  assert.equal(updated.dingtalk.accessToken, 'new-at')
})

test('企业 token 内存缓存命中', async () => {
  mkdirSync(EASYWORK_DIR, { recursive: true })
  writeFileSync(
    TOKEN_FILE,
    JSON.stringify({
      brokerUrl: 'http://broker.test',
      dingtalk: { accessToken: 'x', expireAt: Date.now() + 9999999 },
    }),
  )
  let fetchCount = 0
  globalThis.fetch = (async () => {
    fetchCount++
    return {
      ok: true,
      json: async () => ({ accessToken: 'corp-tok', expireIn: 7200 }),
    }
  }) as unknown as typeof globalThis.fetch

  const r1 = await getCorpAccessToken()
  const r2 = await getCorpAccessToken()
  assert.equal(r1.accessToken, 'corp-tok')
  assert.equal(r2.accessToken, 'corp-tok')
  assert.equal(fetchCount, 1, '第二次应命中缓存，不重复 fetch')
})

test('清理临时家目录', () => {
  rmSync(TMP_HOME, { recursive: true, force: true })
})
