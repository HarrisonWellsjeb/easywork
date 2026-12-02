#!/usr/bin/env node
/**
 * build — apps/mcp 双产物构建。
 *
 * 1. CLI 层（宿主无关）：esbuild 多入口打包 src/cli/scripts/*.ts → dist/cli/scripts/*.js，
 *    内联 @easywork/* workspace 包与 src/cli/utils 纯函数（产物自包含，发布不依赖 workspace）。
 * 2. MCP 壳：src/index.ts → dist/index.js，external @modelcontextprotocol/sdk 与 zod
 *    （真实运行时依赖，发布用 package.json 声明，npx 安装时自动装）。
 * 3. 生成发布用 dist/package.json（bin: easywork-mcp → index.js；version 同步源 package.json），
 *    拷贝 README.md。npm publish 直接 publish dist 目录。
 */
import { build } from 'esbuild'
import {
  cpSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
  existsSync,
  readFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const DIST = join(ROOT, 'dist')

// 0. 清空产物目录
rmSync(DIST, { recursive: true, force: true })
mkdirSync(DIST, { recursive: true })

/** 收集 src/cli/<sub> 下的入口（排除 test 文件）。 */
const collect = (sub: string): string[] =>
  readdirSync(join(ROOT, 'src', 'cli', sub))
    .filter((f) => /\.ts$/.test(f) && !f.includes('.test.'))
    .map((f) => join(ROOT, 'src', 'cli', sub, f))

// 1. CLI 多入口：src/cli/scripts/*.ts → dist/cli/scripts/*.js（内联 workspace 包与 utils）
const entryPoints = collect('scripts')
await build({
  entryPoints,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node18',
  outdir: join(DIST, 'cli', 'scripts'),
  logLevel: 'info',
})

// 2. MCP 壳：src/index.ts → dist/index.js（sdk/zod external）
await build({
  entryPoints: [join(ROOT, 'src', 'index.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node18',
  outfile: join(DIST, 'index.js'),
  external: ['@modelcontextprotocol/sdk', 'zod'],
  logLevel: 'info',
})

// 3. 发布用 package.json（version 同步源；bin 指向 index.js；仅声明真实运行时依赖）
const srcPkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
  version?: string
}
const sdkVersion = srcPkg.version
  ? readDependencyRange(ROOT, '@modelcontextprotocol/sdk')
  : '^1.32.0'
const zodVersion = readDependencyRange(ROOT, 'zod')
writeFileSync(
  join(DIST, 'package.json'),
  JSON.stringify(
    {
      name: 'easywork-mcp',
      version: srcPkg.version ?? '0.0.0',
      type: 'module',
      description:
        'easywork 研发 MCP server：Teambition / GitLab / Figma / 钉钉 / review 原子工具集（stdio）',
      bin: { 'easywork-mcp': 'index.js' },
      engines: { node: '>=20' },
      dependencies: {
        '@modelcontextprotocol/sdk': sdkVersion,
        zod: zodVersion,
      },
      license: 'MIT',
      // publish 永远发官方源（dist 自带 package.json 会绕过仓库根 .npmrc，防全局镜像源劫持）
      publishConfig: { registry: 'https://registry.npmjs.org/', access: 'public' },
      // npm Trusted Publishing（OIDC）要求 repository.url 与发布源 GitHub 仓完全一致
      repository: {
        type: 'git',
        url: 'git+https://github.com/HarrisonWellsjeb/easywork.git',
        directory: 'apps/mcp',
      },
    },
    null,
    2,
  ) + '\n',
)

// 4. 拷贝 README（面向终端用户/AI，随 dist 发布）
const readmeSrc = join(ROOT, 'README.md')
if (existsSync(readmeSrc)) cpSync(readmeSrc, join(DIST, 'README.md'))

console.log('✓ build complete (apps/mcp)')

/** 从源 package.json 的 dependencies 读某依赖的 semver range（缺省兜底）。 */
function readDependencyRange(pkgRoot: string, dep: string): string {
  try {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>
    }
    return pkg.dependencies?.[dep] ?? '*'
  } catch {
    return '*'
  }
}
