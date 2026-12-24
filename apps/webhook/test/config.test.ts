import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadConfig } from '../src/config'

const newDir = (): string => mkdtempSync(join(tmpdir(), 'gw-'))
const writeCfg = (dir: string, obj: Record<string, unknown>): string => {
  const f = join(dir, 'config.local.json')
  writeFileSync(f, JSON.stringify(obj))
  return f
}
const validTeambition = { APP_ID: 'a', APP_SECRET: 'b', ORG_ID: 'o' }

test('配置文件不存在时抛错', () => {
  assert.throws(() => loadConfig(join(newDir(), 'missing.json')), /配置文件不存在/)
})

test('缺少 teambition 凭证时抛错并列出缺失项', () => {
  const f = writeCfg(newDir(), { port: 3000, gitlab: { webhookSecret: 's' } })
  assert.throws(() => loadConfig(f), /配置缺失：.*APP_ID/)
})

test('OPERATOR_ID 可选，不填不报错', () => {
  const f = writeCfg(newDir(), { port: 3000, requireToken: false, teambition: validTeambition })
  const cfg = loadConfig(f)
  assert.equal(cfg.teambition.OPERATOR_ID, undefined)
})

test('requireToken=true 且缺少 webhookSecret 时抛错', () => {
  const f = writeCfg(newDir(), { port: 3000, requireToken: true, teambition: validTeambition })
  assert.throws(() => loadConfig(f), /webhookSecret/)
})

test('requireToken=false 时允许缺少 webhookSecret', () => {
  const f = writeCfg(newDir(), { port: 3000, requireToken: false, teambition: validTeambition })
  const cfg = loadConfig(f)
  assert.equal(cfg.requireToken, false)
})

test('合法配置合并默认值', () => {
  const f = writeCfg(newDir(), {
    port: 8080,
    gitlab: { webhookSecret: 's' },
    teambition: validTeambition,
  })
  const cfg = loadConfig(f)
  assert.equal(cfg.port, 8080)
  assert.equal(cfg.gitlab.webhookSecret, 's')
  assert.equal(cfg.statusNames.defect, '已修复未打包')
  assert.equal(cfg.statusNames.task, '开发完成')
  assert.equal(cfg.tfsUpdateNote, 'MR 已合并，自动流转')
})

test('statusNames 可被覆盖', () => {
  const f = writeCfg(newDir(), {
    gitlab: { webhookSecret: 's' },
    teambition: validTeambition,
    statusNames: { defect: '已修复', task: '完成' },
  })
  const cfg = loadConfig(f)
  assert.equal(cfg.statusNames.defect, '已修复')
  assert.equal(cfg.statusNames.task, '完成')
})

test('statusNamesByProject 未配置时为 undefined', () => {
  const f = writeCfg(newDir(), { requireToken: false, teambition: validTeambition })
  const cfg = loadConfig(f)
  assert.equal(cfg.statusNamesByProject, undefined)
})

test('statusNamesByProject 按 projectId 加载', () => {
  const f = writeCfg(newDir(), {
    requireToken: false,
    teambition: validTeambition,
    statusNamesByProject: {
      '6a4dc311389ccdef3cc7baac': { task: '已完成', defect: '已修复未打包' },
    },
  })
  const cfg = loadConfig(f)
  assert.deepEqual(cfg.statusNamesByProject?.['6a4dc311389ccdef3cc7baac'], {
    task: '已完成',
    defect: '已修复未打包',
  })
})

test('email 段缺失时 cfg.email 为 undefined', () => {
  const f = writeCfg(newDir(), { port: 3000, requireToken: false, teambition: validTeambition })
  const cfg = loadConfig(f)
  assert.equal(cfg.email, undefined)
})

test('email 段完整时正确加载', () => {
  const f = writeCfg(newDir(), {
    port: 3000,
    requireToken: false,
    teambition: validTeambition,
    email: {
      host: 'smtp.example.com',
      port: 465,
      secure: true,
      user: 'sender@example.com',
      pass: 'pwd',
      from: 'X <sender@example.com>',
    },
  })
  const cfg = loadConfig(f)
  assert.equal(cfg.email?.host, 'smtp.example.com')
  assert.equal(cfg.email?.port, 465)
  assert.equal(cfg.email?.user, 'sender@example.com')
})

test('email 段部分缺失时不强制校验（特性禁用）', () => {
  const f = writeCfg(newDir(), {
    port: 3000,
    requireToken: false,
    teambition: validTeambition,
    email: { host: 'smtp.example.com' },
  })
  const cfg = loadConfig(f)
  assert.equal(cfg.email?.host, 'smtp.example.com')
  assert.equal(cfg.email?.port, undefined)
})

test('pollerIntervalMs 默认 120000', () => {
  const f = writeCfg(newDir(), { requireToken: false, teambition: validTeambition })
  const cfg = loadConfig(f)
  assert.equal(cfg.pollerIntervalMs, 120000)
})

test('pollerEnabled 默认 true', () => {
  const f = writeCfg(newDir(), { requireToken: false, teambition: validTeambition })
  const cfg = loadConfig(f)
  assert.equal(cfg.pollerEnabled, true)
})

test('pollerIntervalMs 可被配置覆盖', () => {
  const f = writeCfg(newDir(), {
    requireToken: false,
    teambition: validTeambition,
    pollerIntervalMs: 60000,
    pollerEnabled: false,
  })
  const cfg = loadConfig(f)
  assert.equal(cfg.pollerIntervalMs, 60000)
  assert.equal(cfg.pollerEnabled, false)
})
