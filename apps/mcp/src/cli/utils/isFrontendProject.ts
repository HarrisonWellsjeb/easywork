/**
 * isFrontendProject — 前端项目判定（纯 fs 扫描）。
 *
 * 扫描项目内 package.json（跳过 node_modules/dist 等生成目录，深度 ≤6），
 * 任一 dependencies/devDependencies/peerDependencies 含 react 即视为前端项目。
 * 被 devFlow figma 步、createCommit TDD 门禁、plugin.ts 指令注入共用，
 * 保证三处「是否前端项目」结论一致。
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

/** 扫描时跳过的生成/工具目录。 */
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'build',
  'out',
  '.git',
  '.yunqudev',
  '.opencode',
])

/**
 * 判断 root 是否前端项目（任一 package.json 依赖含 react）。
 * @param root 项目根目录绝对路径
 * @returns 目录不存在返回 false；损坏的 package.json 跳过
 */
export function isFrontendProject(root: string): boolean {
  if (!existsSync(root) || !statSync(root).isDirectory()) return false
  const found: string[] = []
  const walk = (dir: string, depth: number): void => {
    if (depth > 6) return
    let entries: import('node:fs').Dirent[]
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(join(dir, e.name), depth + 1)
      } else if (e.isFile() && e.name === 'package.json') {
        found.push(join(dir, e.name))
      }
    }
  }
  walk(root, 0)
  return found.some((f) => {
    try {
      const pkg = JSON.parse(readFileSync(f, 'utf8')) as {
        dependencies?: Record<string, unknown>
        devDependencies?: Record<string, unknown>
        peerDependencies?: Record<string, unknown>
      }
      return Boolean(
        pkg.dependencies?.react || pkg.devDependencies?.react || pkg.peerDependencies?.react,
      )
    } catch {
      return false
    }
  })
}
