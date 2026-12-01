import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import {
  getAppToken,
  exchangeUserId,
  buildSsoUrl,
  exchangeDingtalkToken,
  refreshDingtalkToken,
  getCorpAccessToken,
} from '../src/oauth'

const API_BASE = 'https://open.teambition.com/api'

/** mock fetch，返回给定 JSON 响应。 */
function mockFetch(respBody: unknown, ok = true, statusText = 'OK') {
  const mocked = mock.fn(async (_url: string, _init?: RequestInit) => ({
    ok,
    status: ok ? 200 : 400,
    statusText,
    json: async () => respBody,
    text: async () => JSON.stringify(respBody),
  }))
  globalThis.fetch = mocked as unknown as typeof globalThis.fetch
  return mocked
}

test('buildSsoUrl 拼接 SSO 授权 URL', () => {
  const url = buildSsoUrl('app-123', 'http://127.0.0.1:17380/callback', 'state-abc', API_BASE)
  assert.equal(
    url,
    'https://open.teambition.com/api/oauth/sso?app_id=app-123&redirect_uri=http%3A%2F%2F127.0.0.1%3A17380%2Fcallback&state=state-abc',
  )
})

test('getAppToken 正确发送 appId/appSecret 并解析响应', async () => {
  const mocked = mockFetch({ appToken: 'token-xyz', expire: 7200 })
  const result = await getAppToken('app-123', 'secret-456', API_BASE)
  assert.equal(result.appToken, 'token-xyz')
  assert.equal(result.expire, 7200)
  const call = mocked.mock.calls[0]
  assert.equal(call.arguments[0], 'https://open.teambition.com/api/appToken')
  const opts = call.arguments[1] as RequestInit
  assert.deepEqual(JSON.parse(opts.body as string), { appId: 'app-123', appSecret: 'secret-456' })
})

test('getAppToken 失败时抛错（含响应体）', async () => {
  mockFetch({ message: 'invalid secret' }, false, 'Bad Request')
  await assert.rejects(getAppToken('a', 'b', API_BASE), /invalid secret/)
})

test('exchangeUserId 正确发送 code + appToken 头，只取 userId', async () => {
  const mocked = mockFetch({
    result: {
      accessToken: 'user-access-token',
      refreshToken: 'user-refresh-token',
      expires: 86400,
      tokenType: 'Bearer',
      userId: 'user-789',
    },
  })
  const result = await exchangeUserId('app-token-1', 'code-abc', API_BASE)
  assert.equal(result.userId, 'user-789')
  const call = mocked.mock.calls[0]
  assert.equal(call.arguments[0], 'https://open.teambition.com/api/oauth/userAccessToken')
  const opts = call.arguments[1] as RequestInit
  assert.equal((opts.headers as Record<string, string>).Authorization, 'Bearer app-token-1')
  assert.deepEqual(JSON.parse(opts.body as string), {
    code: 'code-abc',
    grantType: 'authorization_code',
  })
})

test('exchangeDingtalkToken 正确发送 clientId/clientSecret + authCode，解析响应', async () => {
  const mocked = mockFetch({ accessToken: 'dt-access', refreshToken: 'dt-refresh', expireIn: 7200 })
  const result = await exchangeDingtalkToken('dt-key', 'dt-secret', 'auth-code-1')
  assert.equal(result.accessToken, 'dt-access')
  assert.equal(result.refreshToken, 'dt-refresh')
  assert.equal(result.expiresIn, 7200)
  const call = mocked.mock.calls[0]
  assert.equal(call.arguments[0], 'https://api.dingtalk.com/v1.0/oauth2/userAccessToken')
  const opts = call.arguments[1] as RequestInit
  assert.deepEqual(JSON.parse(opts.body as string), {
    clientId: 'dt-key',
    clientSecret: 'dt-secret',
    code: 'auth-code-1',
    grantType: 'authorization_code',
  })
})

test('exchangeDingtalkToken 失败时抛错（含响应体）', async () => {
  mockFetch({ message: 'invalid code' }, false, 'Bad Request')
  await assert.rejects(exchangeDingtalkToken('k', 's', 'bad'), /invalid code/)
})

test('refreshDingtalkToken 正确发送 refreshToken，解析响应', async () => {
  const mocked = mockFetch({ accessToken: 'dt-new-access', expireIn: 7200 })
  const result = await refreshDingtalkToken('dt-key', 'dt-secret', 'dt-refresh')
  assert.equal(result.accessToken, 'dt-new-access')
  assert.equal(result.expiresIn, 7200)
  const call = mocked.mock.calls[0]
  assert.equal(call.arguments[0], 'https://api.dingtalk.com/v1.0/oauth2/userAccessToken')
  const opts = call.arguments[1] as RequestInit
  assert.deepEqual(JSON.parse(opts.body as string), {
    clientId: 'dt-key',
    clientSecret: 'dt-secret',
    refreshToken: 'dt-refresh',
    grantType: 'refresh_token',
  })
})

test('getCorpAccessToken 正确请求 gettoken 并解析响应', async () => {
  const mocked = mockFetch({ access_token: 'corp-token-xyz', expires_in: 7200, errcode: 0 })
  const result = await getCorpAccessToken('dt-key', 'dt-secret')
  assert.equal(result.accessToken, 'corp-token-xyz')
  assert.equal(result.expireIn, 7200)
  const call = mocked.mock.calls[0]
  const url = call.arguments[0] as string
  assert.ok(url.startsWith('https://oapi.dingtalk.com/gettoken?'))
  assert.ok(url.includes('appkey=dt-key'))
  assert.ok(url.includes('appsecret=dt-secret'))
})

test('getCorpAccessToken errcode 非 0 时抛错', async () => {
  mockFetch({ errcode: 40001, errmsg: 'invalid appkey' })
  await assert.rejects(getCorpAccessToken('bad', 'bad'), /invalid appkey/)
})
