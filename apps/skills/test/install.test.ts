/**
 * 安装器行为测试：对产物 dist/install.js 以子进程方式驱动（与用户 npx 调用同路径），
 * 断言幂等安装、载荷完整性、宿主目录映射与 list 输出。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const BIN = join(__dirname, '..', 'dist', 'install.js')

/** 跑安装器子进程，返回 stdout（失败即抛断言）。 */
function runCli(args: string[], expectCode = 0): string {
  const res = spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' })
  assert.equal(res.status, expectCode, `exit ${res.status}≠${expectCode}: ${res.stderr}`)
  return res.stdout
}

test('install --host claude,agents：写入对应宿主目录，幂等可重复', () => {
  const dir = mkdtempSync(join(tmpdir(), 'easywork-skills-'))
  try {
    const out = runCli(['install', '--host', 'claude,agents', '--dir', dir])
    assert.ok(out.includes('Claude Code'))
    assert.ok(existsSync(join(dir, '.claude/skills/mr-flow/SKILL.md')))
    assert.ok(existsSync(join(dir, '.agents/skills/testplan/SKILL.md')))
    assert.ok(existsSync(join(dir, '.claude/skills/TOOL_CONTRACT.md')))
    // 未指定的宿主不受影响
    assert.ok(!existsSync(join(dir, '.codex/skills')))

    // 幂等：重装后内容仍完整
    runCli(['install', '--host', 'claude,agents', '--dir', dir])
    const md = readFileSync(join(dir, '.claude/skills/mr-flow/SKILL.md'), 'utf8')
    assert.ok(md.includes('MR 全流程'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('list：列出全部场景与描述', () => {
  const out = runCli(['list'])
  for (const name of [
    'mr-flow',
    'commit-gate',
    'batch-defect-fix',
    'testplan',
    'figma-route',
    'artifact-download',
  ]) {
    assert.ok(out.includes(name), `list 缺 ${name}`)
  }
})

test('未知宿主 → 非零退出并提示可选项', () => {
  const res = spawnSync(process.execPath, [BIN, 'install', '--host', 'nope'], {
    encoding: 'utf8',
  })
  assert.equal(res.status, 1)
  assert.ok(res.stderr.includes('claude'))
})
