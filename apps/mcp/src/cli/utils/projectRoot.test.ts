import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolveProjectRoot, resolveWorkflowRoot, resolveCacheDir } from './projectRoot'

/** 创建临时项目根（含 .git 文件）+ 子目录，返回 {root, sub}。 */
function tmpProject(): { root: string; sub: string } {
  const root = mkdtempSync(join(tmpdir(), 'proj-root-'))
  writeFileSync(join(root, '.git'), '') // .git 文件（worktree）也算项目根
  const sub = join(root, 'a', 'b', 'c')
  mkdirSync(sub, { recursive: true })
  return { root, sub }
}

test('resolveProjectRoot 从子目录向上找到含 .git 的根', () => {
  const { root, sub } = tmpProject()
  assert.equal(resolveProjectRoot(sub), root)
  rmSync(root, { recursive: true })
})

test('resolveProjectRoot 未找到 .git 时回退到 start', () => {
  const dir = mkdtempSync(join(tmpdir(), 'no-git-'))
  assert.equal(resolveProjectRoot(dir), dir)
  rmSync(dir, { recursive: true })
})

test('resolveWorkflowRoot 拼到 .yunqudev/workflow', () => {
  const { root, sub } = tmpProject()
  assert.equal(resolveWorkflowRoot(sub), join(root, '.yunqudev', 'workflow'))
  rmSync(root, { recursive: true })
})

test('resolveCacheDir 拼到 .yunqudev/cache', () => {
  const { root, sub } = tmpProject()
  assert.equal(resolveCacheDir(sub), join(root, '.yunqudev', 'cache'))
  rmSync(root, { recursive: true })
})
