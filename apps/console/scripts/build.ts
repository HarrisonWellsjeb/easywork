#!/usr/bin/env node
/**
 * build — esbuild 单入口打包：src/server.ts → dist/server.bundle.js。
 * Docker 单文件部署，无需 node_modules（依赖 fastify/@fastify/multipart 全部内联，
 * node:sqlite 是 Node 24 内置模块）。
 *
 * banner 注入 createRequire：fastify 的传递依赖（avvio 等 CJS）在 ESM bundle 里会触发
 * Dynamic require，esbuild 的 __require helper 在纯 ESM 下报错，故显式提供 require。
 */
import { build, type BuildOptions } from 'esbuild'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const DIST = join(ROOT, 'dist')

const options: BuildOptions = {
  entryPoints: [join(ROOT, 'src', 'server.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node24',
  outfile: join(DIST, 'server.bundle.js'),
  banner: {
    js: "import { createRequire } from 'node:module';\nconst require = createRequire(import.meta.url);",
  },
  logLevel: 'info',
}

await build(options)

// 在 dist/ 生成 package.json，使 .js 产物被识别为 ESM
mkdirSync(DIST, { recursive: true })
writeFileSync(join(DIST, 'package.json'), JSON.stringify({ type: 'module' }, null, 2) + '\n')
