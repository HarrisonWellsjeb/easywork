/**
 * spawn — MCP 工具与 CLI 子脚本之间的桥。
 *
 * 所有域工具的执行体都是 dist/cli/scripts/*.js（esbuild 产物，与 plugin 时代同构），
 * 本模块以子进程方式调用并捕获 stdout/stderr/exit code，序列化为工具返回文本。
 *
 * 布局约定：
 *   产物态：dist/index.js + dist/cli/scripts/*.js（node 直接跑）
 *   开发态：src/index.ts + src/cli/scripts/*.ts（经 tsx loader 跑，便于 pnpm start 调试）
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

/** 子进程执行描述。 */
interface Runner {
  cmd: string
  args: string[]
}

/** 定位子脚本：优先产物态 .js；不存在则回退开发态 .ts（经 tsx loader）。 */
function resolveRunner(script: string): Runner {
  const js = join(__dirname, 'cli', 'scripts', script)
  if (existsSync(js)) return { cmd: 'node', args: [js] }
  const ts = join(__dirname, 'cli', 'scripts', script.replace(/\.js$/, '.ts'))
  if (existsSync(ts)) {
    // tsx 从本包向上解析（workspace root 的 devDependencies）
    const tsx = createRequire(import.meta.url).resolve('tsx')
    return { cmd: 'node', args: ['--import', tsx, ts] }
  }
  throw new Error(`CLI 脚本不存在：${script}（请先 pnpm build）`)
}

/** spawn CLI 子脚本，返回 {stdout, stderr, code}（MCP 进程自身绝不向 stdout 写日志）。 */
export function run(
  script: string,
  args: string[],
  stdin?: string,
): Promise<{ stdout: string; stderr: string; code: number }> {
  const { cmd, args: base } = resolveRunner(script)
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, [...base, ...args], {
      env: { ...process.env, YQ_PROJECT_ROOT: process.env.YQ_PROJECT_ROOT ?? process.cwd() },
    })
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (d: string) => (stdout += d))
    child.stderr.on('data', (d: string) => (stderr += d))
    child.on('error', (err) => reject(err))
    child.on('close', (code) =>
      resolve({ stdout: stdout.trim(), stderr: stderr.trim(), code: code ?? 1 }),
    )
    if (stdin !== undefined) {
      child.stdin.write(stdin)
      child.stdin.end()
    }
  })
}

/** 把子进程结果序列化为工具返回文本（与旧 plugin 时代同构，便于排障）。 */
export function fmt(r: { stdout: string; stderr: string; code: number }): string {
  return JSON.stringify({ ok: r.code === 0, code: r.code, stdout: r.stdout, stderr: r.stderr })
}

/** MCP CallToolResult 的 text 内容块封装。 */
export function text(s: string): { content: Array<{ type: 'text'; text: string }> } {
  return { content: [{ type: 'text', text: s }] }
}

/** 工具执行异常 → isError 结果（而非让协议层报错，便于 agent 看到原因）。 */
export function fail(err: unknown): {
  content: Array<{ type: 'text'; text: string }>
  isError: boolean
} {
  const message = err instanceof Error ? err.message : String(err)
  return {
    content: [{ type: 'text', text: JSON.stringify({ ok: false, error: message }) }],
    isError: true,
  }
}
