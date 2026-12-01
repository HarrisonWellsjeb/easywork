#!/usr/bin/env node
/**
 * 版本检查（CLI 入口）：
 *   - 读取本地包版本，查询 npm registry 最新版本；
 *   - 远程 > 本地 → stdout 输出更新提示文本（供 MCP server 启动时读取后拼进工具输出）；
 *   - 远程 <= 本地或检查失败 → stdout 空。
 *
 * 网络不可达时静默退出（不阻断任何流程）。
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PKG_ROOT = join(__dirname, '..', '..')
const NPM_PACKAGE = 'easywork-mcp'

/** 语义化版本比较：a > b 返回 1，a < b 返回 -1，相等返回 0。非合法版本降级为字符串比较。 */
function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/, '').split('.').map(Number)
  const pb = b.replace(/^v/, '').split('.').map(Number)
  if (pa.some(isNaN) || pb.some(isNaN)) return a < b ? -1 : a > b ? 1 : 0
  for (let i = 0; i < 3; i++) {
    const va = pa[i] ?? 0
    const vb = pb[i] ?? 0
    if (va > vb) return 1
    if (va < vb) return -1
  }
  return 0
}

try {
  const pkg = JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8')) as {
    version?: string
  }
  const localVersion = pkg.version ?? '0.0.0'

  const res = await fetch(`https://registry.npmjs.org/${NPM_PACKAGE}/latest`, {
    signal: AbortSignal.timeout(5000),
  })
  if (!res.ok) process.exit(0)
  const latest = (await res.json()) as { version?: string }
  if (!latest.version) process.exit(0)

  if (compareSemver(latest.version, localVersion) > 0) {
    console.log(
      `检测到 easywork-mcp 有新版本：v${latest.version}（当前 v${localVersion}）。更新：npm i -g easywork-mcp 或重跑 npx easywork-mcp@latest。`,
    )
  }
} catch {
  // 网络不可达，静默
}
