#!/usr/bin/env node
/**
 * build — apps/mcp 构建。
 *
 * esbuild 打包 src/index.ts → dist/index.js：@modelcontextprotocol/sdk 与 zod 为真实
 * 运行时依赖（external，源 package.json 已声明，npx 安装时自动装），其余全部内联——
 * 域工具直接 import 脚本核心函数（进程内调用，无子进程），@easywork/* workspace 包、
 * CLI 脚本与 utils 一并打进单文件产物。
 *
 * 发布走常规 files 模式：源 package.json 即发布身份（bin/files/publishConfig 声明于彼），
 * npm publish 在包根 apps/mcp 执行，files: ["dist", "README.md"] 圈定发布内容。
 */
import { build } from 'esbuild'
import { cpSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const DIST = join(ROOT, 'dist')

// 0. 清空产物目录
rmSync(DIST, { recursive: true, force: true })

// 1. MCP 壳：src/index.ts → dist/index.js（sdk/zod external，其余全部内联）
await build({
  entryPoints: [join(ROOT, 'src', 'index.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  outfile: join(DIST, 'index.js'),
  external: ['@modelcontextprotocol/sdk', 'zod'],
  logLevel: 'info',
})

// 2. e2e 报告渲染器 CLI：src/cli/scripts/e2eReport.ts → dist/e2e-report.js（bin easywork-e2e-report）
await build({
  entryPoints: [join(ROOT, 'src', 'cli', 'scripts', 'e2eReport.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  outfile: join(DIST, 'e2e-report.js'),
  logLevel: 'info',
})

// 3. skills 约定随产物分发：仓库根 skills/ → dist/skills（运行时 src/skills.ts 从 dist/skills 读全文）
cpSync(join(ROOT, '..', '..', 'skills'), join(DIST, 'skills'), { recursive: true })

console.log('✓ build complete (apps/mcp)')
