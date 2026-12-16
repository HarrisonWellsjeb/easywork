import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPublicKey, randomBytes, verify as cryptoVerify } from 'node:crypto'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Fastify, { type FastifyInstance } from 'fastify'
import { buildOauthRoutes, loadOrCreateAsKeys, pkceS256 } from '../src/oauthAs'
import { issuePersonalToken, revokePersonalTokens } from '../src/personalTokens'

interface TestContext {
  app: FastifyInstance
  dir: string
  tokensFile: string
  keysFile: string
  clientId: string
  redirectUri: string
  verifier: string
  challenge: string
}

async function withApp(fn: (ctx: TestContext) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'ewp-as-'))
  const tokensFile = join(dir, 'personal-tokens.json')
  const keysFile = join(dir, '.as-keys.json')
  const app = Fastify({ logger: false })
  buildOauthRoutes(app, { keysFile, personalTokensFile: tokensFile, issuer: 'http://as.test' })
  try {
    const res = await app.inject({
      method: 'POST',
      url: '/oauth/register',
      payload: { client_name: 'mcp-host', redirect_uris: ['http://127.0.0.1:9999/cb'] },
    })
    assert.equal(res.statusCode, 201)
    const verifier = randomBytes(32).toString('base64url')
    const ctx: TestContext = {
      app,
      dir,
      tokensFile,
      keysFile,
      clientId: (res.json() as { client_id: string }).client_id,
      redirectUri: 'http://127.0.0.1:9999/cb',
      verifier,
      challenge: pkceS256(verifier),
    }
    await fn(ctx)
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * CIMD（MCP 2.0 SEP-991）：client_id 即 metadata document URL；authorize 302 回传 iss（RFC 9207）；
 * /.well-known/openid-configuration 是 AS metadata 的 OIDC Discovery 别名。
 */
test('CIMD：client_id 为 metadata document URL 时按需拉取验证 redirect_uris', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ewp-as-'))
  const tokensFile = join(dir, 'personal-tokens.json')
  const { token } = issuePersonalToken('王五', tokensFile)
  const cimdUrl = 'http://cimd.example/client-metadata.json'
  const app = Fastify({ logger: false })
  const fetchCalls: string[] = []
  buildOauthRoutes(app, {
    keysFile: join(dir, '.as-keys.json'),
    personalTokensFile: tokensFile,
    issuer: 'http://as.test',
    fetch: async (input) => {
      fetchCalls.push(String(input))
      return new Response(JSON.stringify({ redirect_uris: ['http://127.0.0.1:9999/cb'] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    },
  })
  try {
    const verifier = randomBytes(32).toString('base64url')
    const q = new URLSearchParams({
      response_type: 'code',
      client_id: cimdUrl,
      redirect_uri: 'http://127.0.0.1:9999/cb',
      code_challenge: pkceS256(verifier),
      code_challenge_method: 'S256',
      state: 's1',
    })
    const post = await app.inject({
      method: 'POST',
      url: '/oauth/authorize',
      payload: `${q}&token=${encodeURIComponent(token)}`,
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    })
    assert.equal(post.statusCode, 302)
    const loc = new URL(post.headers.location ?? '')
    assert.ok(loc.searchParams.get('code'))
    assert.equal(loc.searchParams.get('state'), 's1')
    assert.equal(loc.searchParams.get('iss'), 'http://as.test') // RFC 9207
    assert.deepEqual(fetchCalls, [cimdUrl])

    // redirect_uri 不在 document 内 → 拒绝（5min 缓存内不再 fetch）
    q.set('redirect_uri', 'http://evil.example/cb')
    const bad = await app.inject({
      method: 'POST',
      url: '/oauth/authorize',
      payload: `${q}&token=${encodeURIComponent(token)}`,
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    })
    assert.equal(bad.statusCode, 400)
    assert.equal(fetchCalls.length, 1)

    // 拉取抛错（网络不可达）→ 按未注册拒绝
    const app2 = Fastify({ logger: false })
    buildOauthRoutes(app2, {
      keysFile: join(dir, '.as-keys.json'),
      personalTokensFile: tokensFile,
      issuer: 'http://as.test',
      fetch: async () => {
        throw new Error('network down')
      },
    })
    q.set('redirect_uri', 'http://127.0.0.1:9999/cb')
    const down = await app2.inject({
      method: 'POST',
      url: '/oauth/authorize',
      payload: `${q}&token=${encodeURIComponent(token)}`,
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    })
    assert.equal(down.statusCode, 400)
    await app2.close()
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('OIDC Discovery 别名：/.well-known/openid-configuration 返回同一 AS metadata', async () => {
  await withApp(async (ctx) => {
    const a = await ctx.app.inject({
      method: 'GET',
      url: '/.well-known/oauth-authorization-server',
    })
    const b = await ctx.app.inject({ method: 'GET', url: '/.well-known/openid-configuration' })
    assert.equal(a.statusCode, 200)
    assert.equal(b.statusCode, 200)
    assert.deepEqual(a.json(), b.json())
  })
})
function authorizeQuery(ctx: TestContext): Record<string, string> {
  return {
    response_type: 'code',
    client_id: ctx.clientId,
    redirect_uri: ctx.redirectUri,
    code_challenge: ctx.challenge,
    code_challenge_method: 'S256',
    state: 'st-123',
    resource: 'http://rs.test/mcp',
  }
}

/** 全流程：authorize POST → 从 302 Location 解出 code。 */
async function obtainCode(ctx: TestContext, token: string): Promise<string> {
  const res = await ctx.app.inject({
    method: 'POST',
    url: '/oauth/authorize',
    payload: { ...authorizeQuery(ctx), token },
  })
  assert.equal(res.statusCode, 302)
  const location = new URL(res.headers.location as string)
  return location.searchParams.get('code') as string
}

async function exchangeCode(ctx: TestContext, code: string, verifier = ctx.verifier) {
  return ctx.app.inject({
    method: 'POST',
    url: '/oauth/token',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    payload: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: ctx.clientId,
      redirect_uri: ctx.redirectUri,
      code_verifier: verifier,
    }).toString(),
  })
}

test('DCR：合法注册 201；redirect_uris 缺失/非 http(s) 400', async () => {
  await withApp(async (ctx) => {
    const bad1 = await ctx.app.inject({ method: 'POST', url: '/oauth/register', payload: {} })
    assert.equal(bad1.statusCode, 400)
    const bad2 = await ctx.app.inject({
      method: 'POST',
      url: '/oauth/register',
      payload: { redirect_uris: ['ftp://x'] },
    })
    assert.equal(bad2.statusCode, 400)
    const ok = await ctx.app.inject({
      method: 'POST',
      url: '/oauth/register',
      payload: { redirect_uris: ['https://a/cb'] },
    })
    assert.equal(ok.statusCode, 201)
    assert.match((ok.json() as { client_id: string }).client_id, /^[\w-]{40,}$/)
  })
})

test('密钥文件：首启生成 600 权限，再载入同一 kid', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ewp-as-keys-'))
  try {
    const file = join(dir, '.as-keys.json')
    const first = loadOrCreateAsKeys(file)
    assert.ok(first.privateJwk.d)
    assert.ok(!('d' in first.publicJwk))
    assert.equal(statSync(file).mode & 0o777, 0o600)
    const second = loadOrCreateAsKeys(file)
    assert.equal(second.kid, first.kid)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('authorize：GET 表单含隐藏参数；缺参数 400；坏 ewp token 400；成功 302 带 code/state', async () => {
  await withApp(async (ctx) => {
    const page = await ctx.app.inject({
      method: 'GET',
      url: '/oauth/authorize',
      query: authorizeQuery(ctx),
    })
    assert.equal(page.statusCode, 200)
    assert.match(page.body, /name="token"/)
    assert.match(page.body, /name="code_challenge"/)

    const missing = { ...authorizeQuery(ctx) } as Record<string, string>
    delete missing.code_challenge
    const bad = await ctx.app.inject({ method: 'GET', url: '/oauth/authorize', query: missing })
    assert.equal(bad.statusCode, 400)

    const wrong = await ctx.app.inject({
      method: 'POST',
      url: '/oauth/authorize',
      payload: { ...authorizeQuery(ctx), token: 'ewp_wrong' },
    })
    assert.equal(wrong.statusCode, 400)

    const { token } = issuePersonalToken('张三', ctx.tokensFile)
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/oauth/authorize',
      payload: { ...authorizeQuery(ctx), token },
    })
    assert.equal(res.statusCode, 302)
    const location = new URL(res.headers.location as string)
    assert.equal(`${location.origin}${location.pathname}`, ctx.redirectUri)
    assert.equal(location.searchParams.get('state'), 'st-123')
    assert.ok(location.searchParams.get('code'))
  })
})

test('token 交换：对 verifier 成功；错 verifier 400；code 复用 400；JWT 可被 JWKS 验签且 claims 正确', async () => {
  await withApp(async (ctx) => {
    const { token } = issuePersonalToken('李四', ctx.tokensFile)
    const code = await obtainCode(ctx, token)

    const bad = await exchangeCode(ctx, code, 'wrong-verifier')
    assert.equal(bad.statusCode, 400)
    assert.equal((bad.json() as { error: string }).error, 'invalid_grant')

    const ok = await exchangeCode(ctx, code)
    assert.equal(ok.statusCode, 200)
    const body = ok.json() as {
      access_token: string
      token_type: string
      expires_in: number
      refresh_token: string
      scope: string
    }
    assert.equal(body.token_type, 'Bearer')
    assert.equal(body.expires_in, 600)
    assert.equal(body.scope, 'easywork:all')

    const reused = await exchangeCode(ctx, code)
    assert.equal(reused.statusCode, 400)

    const jwksRes = await ctx.app.inject({ method: 'GET', url: '/.well-known/jwks.json' })
    assert.equal(jwksRes.statusCode, 200)
    const jwk = (jwksRes.json() as { keys: Array<Record<string, string>> }).keys[0]
    assert.equal(jwk.kty, 'EC')
    assert.equal(jwk.crv, 'P-256')
    assert.equal(jwk.alg, 'ES256')
    assert.equal(jwk.use, 'sig')
    assert.ok(!('d' in jwk))

    const [h, p, s] = body.access_token.split('.')
    const header = JSON.parse(Buffer.from(h, 'base64url').toString()) as {
      alg: string
      kid: string
    }
    assert.equal(header.alg, 'ES256')
    assert.equal(header.kid, jwk.kid)
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString()) as {
      iss: string
      aud: string
      sub: string
      exp: number
    }
    assert.equal(claims.iss, 'http://as.test')
    assert.equal(claims.aud, 'http://rs.test/mcp')
    assert.equal(claims.sub, '李四')
    assert.ok(claims.exp > Math.floor(Date.now() / 1000))

    const pub = createPublicKey({
      key: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y },
      format: 'jwk',
    })
    const valid = cryptoVerify(
      'sha256',
      Buffer.from(`${h}.${p}`),
      { key: pub, dsaEncoding: 'ieee-p1363' },
      Buffer.from(s, 'base64url'),
    )
    assert.ok(valid)
  })
})

test('refresh：轮换签发；旧 refresh 复用 400；吊销 ewp 后 refresh 400', async () => {
  await withApp(async (ctx) => {
    const { token } = issuePersonalToken('王五', ctx.tokensFile)
    const code = await obtainCode(ctx, token)
    const first = (await exchangeCode(ctx, code)).json() as { refresh_token: string }

    const refreshRes = await ctx.app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: first.refresh_token,
      }).toString(),
    })
    assert.equal(refreshRes.statusCode, 200)
    const second = refreshRes.json() as { access_token: string; refresh_token: string }
    assert.notEqual(second.refresh_token, first.refresh_token)

    const reuse = await ctx.app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: first.refresh_token,
      }).toString(),
    })
    assert.equal(reuse.statusCode, 400)

    revokePersonalTokens('王五', ctx.tokensFile)
    const blocked = await ctx.app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: second.refresh_token,
      }).toString(),
    })
    assert.equal(blocked.statusCode, 400)
    assert.equal((blocked.json() as { error: string }).error, 'invalid_grant')
  })
})

test('AS metadata：issuer 与各 endpoint 指向 issuer 基址', async () => {
  await withApp(async (ctx) => {
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/.well-known/oauth-authorization-server',
    })
    assert.equal(res.statusCode, 200)
    const meta = res.json() as Record<string, unknown>
    assert.equal(meta.issuer, 'http://as.test')
    assert.equal(meta.authorization_endpoint, 'http://as.test/oauth/authorize')
    assert.equal(meta.token_endpoint, 'http://as.test/oauth/token')
    assert.equal(meta.registration_endpoint, 'http://as.test/oauth/register')
    assert.equal(meta.jwks_uri, 'http://as.test/.well-known/jwks.json')
    assert.deepEqual(meta.token_endpoint_auth_methods_supported, ['none'])
    assert.deepEqual(meta.code_challenge_methods_supported, ['S256'])
  })
})

test('缺省 aud：authorize 无 resource 时 JWT aud=easywork-mcp', async () => {
  await withApp(async (ctx) => {
    const { token } = issuePersonalToken('赵六', ctx.tokensFile)
    const query = authorizeQuery(ctx)
    delete query.resource
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/oauth/authorize',
      payload: { ...query, token },
    })
    assert.equal(res.statusCode, 302)
    const code = new URL(res.headers.location as string).searchParams.get('code') as string
    const body = (await exchangeCode(ctx, code)).json() as { access_token: string }
    const claims = JSON.parse(
      Buffer.from(body.access_token.split('.')[1], 'base64url').toString(),
    ) as { aud: string }
    assert.equal(claims.aud, 'easywork-mcp')
  })
})
