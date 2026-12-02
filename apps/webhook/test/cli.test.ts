import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execSync } from 'node:child_process'

const CLI = join(import.meta.dirname, '..', 'src', 'cli.ts')

/** 创建临时配置文件，返回路径。 */
const setup = (content?: Record<string, unknown>): string => {
  const dir = mkdtempSync(join(tmpdir(), 'yq-cli-test-'))
  const file = join(dir, 'config.local.json')
  if (content) writeFileSync(file, JSON.stringify(content))
  return file
}

/** 运行 CLI 命令，返回 stdout。 */
const run = (file: string, ...args: string[]): string =>
  execSync(`node --import tsx ${CLI} ${args.join(' ')}`, {
    env: { ...process.env, EASYWORK_CONFIG: file },
    encoding: 'utf8',
  }).trim()

/** 从配置文件中按 dot notation 取值。 */
const getPath = (file: string, path: string): unknown => {
  const obj = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
  return path.split('.').reduce<unknown>((cur, key) => {
    if (cur !== null && typeof cur === 'object') {
      return (cur as Record<string, unknown>)[key]
    }
    return undefined
  }, obj)
}

test('show 输出脱敏后的配置', () => {
  const file = setup({ teambition: { APP_SECRET: 'very-secret-value' } })
  const out = run(file, 'show')
  assert.match(out, /very\*+/)
  assert.doesNotMatch(out, /very-secret-value/)
  rmSync(join(file, '..'), { recursive: true })
})

test('get 按 dot notation 取值', () => {
  const file = setup({ teambition: { APP_ID: 'abc123' } })
  const out = run(file, 'get', 'teambition.APP_ID')
  assert.equal(JSON.parse(out), 'abc123')
  rmSync(join(file, '..'), { recursive: true })
})

test('get 嵌套取值', () => {
  const file = setup({ statusNames: { defect: '已修复未打包' } })
  const out = run(file, 'get', 'statusNames.defect')
  assert.equal(JSON.parse(out), '已修复未打包')
  rmSync(join(file, '..'), { recursive: true })
})

test('set 设置字符串值', () => {
  const file = setup({ teambition: {} })
  run(file, 'set', 'teambition.APP_ID', 'new-id')
  assert.equal(getPath(file, 'teambition.APP_ID'), 'new-id')
  rmSync(join(file, '..'), { recursive: true })
})

test('set 自动识别 boolean', () => {
  const file = setup({})
  run(file, 'set', 'requireToken', 'false')
  assert.equal(getPath(file, 'requireToken'), false)
  rmSync(join(file, '..'), { recursive: true })
})

test('set 自动识别 number', () => {
  const file = setup({})
  run(file, 'set', 'port', '3001')
  assert.equal(getPath(file, 'port'), 3001)
  rmSync(join(file, '..'), { recursive: true })
})

test('set 支持 dot notation 创建中间对象', () => {
  const file = setup({})
  run(file, 'set', 'teambition.OPERATOR_ID', 'op-123')
  assert.equal(getPath(file, 'teambition.OPERATOR_ID'), 'op-123')
  rmSync(join(file, '..'), { recursive: true })
})

test('init 创建模板配置', () => {
  const dir = mkdtempSync(join(tmpdir(), 'yq-cli-init-'))
  const file = join(dir, 'config.local.json')
  process.env.EASYWORK_CONFIG = file
  execSync(`node --import tsx ${CLI} init`, { encoding: 'utf8' })
  assert.ok(existsSync(file))
  const cfg = JSON.parse(readFileSync(file, 'utf8'))
  assert.ok(cfg.teambition)
  assert.ok(cfg.gitlab)
  assert.ok(cfg.statusNames)
  delete process.env.EASYWORK_CONFIG
  rmSync(dir, { recursive: true })
})
