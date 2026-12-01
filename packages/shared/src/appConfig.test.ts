/**
 * appConfig 单测：EASYWORK_CONFIG 指定路径读取、requireAppConfig 缺失指引、损坏文件容错。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { appConfigFile, readAppConfig, requireAppConfig, APP_CONFIG_GUIDE } =
  await import('./appConfig')

/** 建临时配置文件并设 EASYWORK_CONFIG，返回清理函数。 */
function setupWithConfig(content: string): { file: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), 'easywork-cfg-'))
  const file = join(dir, 'config.json')
  writeFileSync(file, content, 'utf8')
  const prev = process.env.EASYWORK_CONFIG
  process.env.EASYWORK_CONFIG = file
  return {
    file,
    cleanup: () => {
      if (prev !== undefined) process.env.EASYWORK_CONFIG = prev
      else delete process.env.EASYWORK_CONFIG
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

const VALID_CONFIG = JSON.stringify({
  brokerUrl: 'http://broker.internal:3001',
  teambition: { appId: 'tb-app', orgId: 'org-1' },
  gitlab: { appId: 'gl-app', apiBase: 'http://gitlab.internal' },
  figma: { appId: 'fg-app' },
  dingtalk: { appKey: 'dt-key' },
})

test('readAppConfig：EASYWORK_CONFIG 指定路径读取', () => {
  const { file, cleanup } = setupWithConfig(VALID_CONFIG)
  try {
    assert.equal(appConfigFile(), file)
    const cfg = readAppConfig()
    assert.equal(cfg?.brokerUrl, 'http://broker.internal:3001')
    assert.equal(cfg?.teambition.appId, 'tb-app')
    assert.equal(cfg?.gitlab.apiBase, 'http://gitlab.internal')
    assert.equal(cfg?.figma.appId, 'fg-app')
    assert.equal(cfg?.dingtalk.appKey, 'dt-key')
  } finally {
    cleanup()
  }
})

test('requireAppConfig：缺配置抛错并附完整指引', () => {
  const dir = mkdtempSync(join(tmpdir(), 'easywork-cfg-empty-'))
  const prev = process.env.EASYWORK_CONFIG
  process.env.EASYWORK_CONFIG = join(dir, 'no-such.json') // 指向不存在的文件
  try {
    assert.throws(
      () => requireAppConfig(),
      (err: Error) => {
        assert.ok(err.message.includes('~/.easywork/config.json'))
        assert.ok(err.message.includes('"brokerUrl"'))
        assert.ok(err.message.includes('EASYWORK_CONFIG'))
        assert.equal(err.message, APP_CONFIG_GUIDE)
        return true
      },
    )
  } finally {
    if (prev !== undefined) process.env.EASYWORK_CONFIG = prev
    else delete process.env.EASYWORK_CONFIG
    rmSync(dir, { recursive: true, force: true })
  }
})

test('readAppConfig：损坏 JSON 返回 null', () => {
  const { cleanup } = setupWithConfig('{broken')
  try {
    assert.equal(readAppConfig(), null)
  } finally {
    cleanup()
  }
})
