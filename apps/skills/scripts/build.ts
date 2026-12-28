#!/usr/bin/env node
/**
 * build — apps/skills 构建。
 *
 * esbuild 打包 src/install.ts → dist/install.js（零运行时依赖，全部内联），并把仓库根
 * skills/ 约定载荷（SKILL.md 场景集 + TOOL_CONTRACT.md）拷进 dist/skills——npm files
 * 只圈 dist，安装器与载荷同走一个目录，发布即自洽。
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

// 1. 安装器：src/install.ts → dist/install.js（零依赖单文件，无 external）
await build({
  entryPoints: [join(ROOT, 'src', 'install.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  outfile: join(DIST, 'install.js'),
  logLevel: 'info',
})

// 2. skills 约定载荷：仓库根 skills/ → dist/skills（源码态向上三级到仓库根）
cpSync(join(ROOT, '..', '..', 'skills'), join(DIST, 'skills'), { recursive: true })

console.log('✓ build complete (apps/skills)')
