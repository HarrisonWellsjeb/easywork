import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isFrontendProject } from './isFrontendProject'

/** 写一个最小 package.json 到 dir。 */
function writePkg(dir: string, deps: Record<string, string>): void {
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: deps }, null, 2))
}

test('dependencies 含 react → 前端项目', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fe-'))
  writePkg(dir, { react: '^18.0.0' })
  assert.equal(isFrontendProject(dir), true)
  rmSync(dir, { recursive: true })
})

test('devDependencies / peerDependencies 含 react 也算', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fe-'))
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({ devDependencies: { react: '^19.0.0' }, peerDependencies: {} }),
  )
  assert.equal(isFrontendProject(dir), true)
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({ dependencies: {}, peerDependencies: { react: '>=18' } }),
  )
  assert.equal(isFrontendProject(dir), true)
  rmSync(dir, { recursive: true })
})

test('无 react 依赖 → 非前端项目', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fe-'))
  writePkg(dir, { express: '^4.0.0' })
  assert.equal(isFrontendProject(dir), false)
  rmSync(dir, { recursive: true })
})

test('跳过 node_modules 等生成目录里的 react 依赖', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fe-'))
  for (const skip of ['node_modules', 'dist', 'build', 'out', '.yunqudev', '.opencode']) {
    const sub = join(dir, skip, 'lib')
    mkdirSync(sub, { recursive: true })
    writePkg(sub, { react: '^18.0.0' })
  }
  assert.equal(isFrontendProject(dir), false)
  rmSync(dir, { recursive: true })
})

test('子目录（深度 ≤6）里的 react 依赖也算', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fe-'))
  const sub = join(dir, 'packages', 'web')
  mkdirSync(sub, { recursive: true })
  writePkg(sub, { react: '^18.0.0' })
  assert.equal(isFrontendProject(dir), true)
  rmSync(dir, { recursive: true })
})

test('目录不存在 → false（不抛错）', () => {
  assert.equal(isFrontendProject(join(tmpdir(), 'fe-not-exist-xyz')), false)
})

test('损坏的 package.json 跳过，不影响其余', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fe-'))
  writeFileSync(join(dir, 'package.json'), '{not json')
  const sub = join(dir, 'web')
  mkdirSync(sub, { recursive: true })
  writePkg(sub, { react: '^18.0.0' })
  assert.equal(isFrontendProject(dir), true)
  rmSync(dir, { recursive: true })
})
