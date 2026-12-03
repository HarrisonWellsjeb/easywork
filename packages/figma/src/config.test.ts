import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'

import { getFigmaConfig, resetSecretsCache } from './config'

const ORIG_ENV = process.env.FIGMA_TOKEN
const HOME = mkdtempSync(join(tmpdir(), 'figma-test-'))
const TOKEN_FILE = join(HOME, 'user-token.json')

before(() => {
  delete process.env.FIGMA_TOKEN
  process.env.EASYWORK_HOME = HOME
})

after(() => {
  if (ORIG_ENV === undefined) delete process.env.FIGMA_TOKEN
  else process.env.FIGMA_TOKEN = ORIG_ENV
  delete process.env.EASYWORK_HOME
  resetSecretsCache()
  rmSync(HOME, { recursive: true, force: true })
})

test('env FIGMA_TOKEN 优先于 user-token.json', async () => {
  process.env.FIGMA_TOKEN = 'env-token'
  resetSecretsCache()
  const cfg = await getFigmaConfig()
  assert.equal(cfg.TOKEN, 'env-token')
  delete process.env.FIGMA_TOKEN
})

test('user-token.json figma 段的 accessToken 被读取', async () => {
  delete process.env.FIGMA_TOKEN
  mkdirSync(HOME, { recursive: true })
  writeFileSync(
    TOKEN_FILE,
    JSON.stringify({
      figma: { accessToken: 'oauth-at', refreshToken: 'rt', expireAt: Date.now() + 9999999 },
    }),
    'utf8',
  )
  resetSecretsCache()
  const cfg = await getFigmaConfig()
  assert.equal(cfg.TOKEN, 'oauth-at')
})

test('两者都缺失时返回空 TOKEN', async () => {
  delete process.env.FIGMA_TOKEN
  rmSync(TOKEN_FILE, { force: true }) // 删除上一用例写入的 token 文件
  resetSecretsCache()
  const cfg = await getFigmaConfig()
  assert.equal(cfg.TOKEN, '')
})

test('resetSecretsCache 后重新读取', async () => {
  process.env.FIGMA_TOKEN = 'first'
  resetSecretsCache()
  const cfg1 = await getFigmaConfig()
  assert.equal(cfg1.TOKEN, 'first')
  process.env.FIGMA_TOKEN = 'second'
  // env 每次实时读，不需要 reset
  const cfg2 = await getFigmaConfig()
  assert.equal(cfg2.TOKEN, 'second')
  delete process.env.FIGMA_TOKEN
  resetSecretsCache()
})
