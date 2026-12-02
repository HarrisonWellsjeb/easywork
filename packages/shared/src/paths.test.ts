/**
 * paths/tokenFile 单测：env 覆盖、路径约定、读写行为。
 * 用临时目录伪造 HOME（EASYWORK_HOME 覆盖），不触碰真实用户目录。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { easyworkHome, userTokenFile, secretsFile } = await import('./paths')
const { readUserTokenFile, writeUserTokenFile, updateTokenSection } = await import('./tokenFile')

/** 建临时家目录并设 EASYWORK_HOME，返回清理函数与目录路径。 */
function setup(): { home: string; cleanup: () => void } {
  const home = mkdtempSync(join(tmpdir(), 'easywork-test-'))
  const prev = process.env.EASYWORK_HOME
  process.env.EASYWORK_HOME = home
  return {
    home,
    cleanup: () => {
      if (prev !== undefined) process.env.EASYWORK_HOME = prev
      else delete process.env.EASYWORK_HOME
      rmSync(home, { recursive: true, force: true })
    },
  }
}

test('easyworkHome：EASYWORK_HOME env 覆盖生效', () => {
  const { home, cleanup } = setup()
  try {
    assert.equal(easyworkHome(), home)
  } finally {
    cleanup()
  }
})

test('easyworkHome：无 env 时默认 ~/.easywork', () => {
  const prev = process.env.EASYWORK_HOME
  delete process.env.EASYWORK_HOME
  try {
    assert.ok(easyworkHome().endsWith('.easywork'))
  } finally {
    if (prev !== undefined) process.env.EASYWORK_HOME = prev
  }
})

test('readUserTokenFile：读家目录下文件', () => {
  const { home, cleanup } = setup()
  try {
    writeUserTokenFile({ brokerUrl: 'http://x', gitlab: { accessToken: 'new' } })
    assert.equal((readUserTokenFile()?.gitlab as { accessToken: string }).accessToken, 'new')
    assert.ok(userTokenFile().startsWith(home))
  } finally {
    cleanup()
  }
})

test('readUserTokenFile：文件不存在 → null', () => {
  const { cleanup } = setup()
  try {
    assert.equal(readUserTokenFile(), null)
  } finally {
    cleanup()
  }
})

test('writeUserTokenFile：写 + 目录自动创建', () => {
  const { home, cleanup } = setup()
  try {
    const f = join(home, 'user-token.json')
    writeUserTokenFile({ a: 1 })
    assert.ok(existsSync(f))
    assert.deepEqual(JSON.parse(readFileSync(f, 'utf8')), { a: 1 })
  } finally {
    cleanup()
  }
})

test('updateTokenSection：合并保留其他段', () => {
  const { cleanup } = setup()
  try {
    writeUserTokenFile({ brokerUrl: 'http://x', teambition: { appId: '1' } })
    updateTokenSection('gitlab', { accessToken: 't', refreshToken: 'r' })
    const after = readUserTokenFile() as Record<string, unknown>
    assert.deepEqual(after.teambition, { appId: '1' })
    assert.deepEqual(after.gitlab, { accessToken: 't', refreshToken: 'r' })
    assert.equal(after.brokerUrl, 'http://x')
  } finally {
    cleanup()
  }
})

test('updateTokenSection：无现有文件时新建（含空对象兜底）', () => {
  const { cleanup } = setup()
  try {
    const updated = updateTokenSection('figma', { accessToken: 'f' }) as Record<string, unknown>
    assert.deepEqual(updated.figma, { accessToken: 'f' })
    assert.ok(existsSync(userTokenFile()))
  } finally {
    cleanup()
  }
})

test('readUserTokenFile：损坏 JSON 不抛异常，返回 null', () => {
  const { cleanup } = setup()
  try {
    writeFileSync(userTokenFile(), '{broken', 'utf8')
    assert.equal(readUserTokenFile(), null)
  } finally {
    cleanup()
  }
})

test('secretsFile：跟随家目录（env 覆盖生效）', () => {
  const { home, cleanup } = setup()
  try {
    assert.equal(secretsFile(), join(home, 'secrets.json'))
  } finally {
    cleanup()
  }
})

test('secretsFile：无 env 时默认 ~/.easywork/secrets.json', () => {
  const prev = process.env.EASYWORK_HOME
  delete process.env.EASYWORK_HOME
  try {
    assert.ok(secretsFile().endsWith(join('.easywork', 'secrets.json')))
  } finally {
    if (prev !== undefined) process.env.EASYWORK_HOME = prev
    else delete process.env.EASYWORK_HOME
  }
})
