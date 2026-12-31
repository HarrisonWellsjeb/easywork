#!/usr/bin/env node
/**
 * easywork-skills 安装器：把 skills 约定场景集（SKILL.md）装进各宿主 agent 的 skills
 * 目录，获得宿主原生的渐进披露（description 常驻、正文按需读）。
 *
 * 用法：
 *   easywork-skills install [--host claude,codex,cursor,opencode,agents|all] [--global] [--dir <项目根>]
 *   easywork-skills list
 *
 * 默认：--host all、项目级安装（--dir 缺省取 cwd）。幂等：重复安装覆盖同名场景目录。
 * 约定正文见 skills/TOOL_CONTRACT.md；工具实现用 easywork-mcp（或任何兼容实现）。
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** 各宿主的 skills 目录（project 相对项目根，global 相对 ~）。 */
const HOSTS: Record<string, { label: string; project: string; global: string }> = {
  claude: { label: 'Claude Code', project: '.claude/skills', global: '.claude/skills' },
  codex: { label: 'Codex', project: '.codex/skills', global: '.codex/skills' },
  cursor: { label: 'Cursor', project: '.cursor/skills', global: '.cursor/skills' },
  opencode: {
    label: 'opencode',
    project: '.opencode/skills',
    global: '.config/opencode/skills',
  },
  agents: {
    label: 'Agent Skills 通用（.agents，多家宿主共用）',
    project: '.agents/skills',
    global: '.agents/skills',
  },
}

const __dirname = dirname(fileURLToPath(import.meta.url))

/** 定位 skills 约定载荷：产物态 dist/skills；源码态（src/）向上三级到仓库根 skills/。 */
function payloadDir(): string {
  const candidates = [join(__dirname, 'skills'), join(__dirname, '..', '..', '..', 'skills')]
  for (const dir of candidates) {
    if (existsSync(join(dir, 'TOOL_CONTRACT.md'))) return dir
  }
  throw new Error('未找到 skills 约定载荷（应含 TOOL_CONTRACT.md；源码态先 pnpm build）')
}

/** 载荷内全部场景目录名（含 SKILL.md 的子目录），按名排序。 */
function skillNames(payload: string): string[] {
  return readdirSync(payload, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(payload, e.name, 'SKILL.md')))
    .map((e) => e.name)
    .sort()
}

/** 复制全部场景 + TOOL_CONTRACT.md 到目标 skills 目录（幂等覆盖），返回目标路径。 */
function installTo(payload: string, skillsDir: string): string {
  mkdirSync(skillsDir, { recursive: true })
  for (const name of skillNames(payload)) {
    cpSync(join(payload, name), join(skillsDir, name), { recursive: true, force: true })
  }
  cpSync(join(payload, 'TOOL_CONTRACT.md'), join(skillsDir, 'TOOL_CONTRACT.md'), {
    force: true,
  })
  return skillsDir
}

function printUsage(): void {
  const hostDirs = Object.entries(HOSTS)
    .map(
      ([k, v]) =>
        `${k}=${v.project === v.global ? v.project : `${v.project}(项目)/${v.global}(全局)`}`,
    )
    .join('  ')
  console.log(`easywork-skills — easywork 场景编排 skills 约定安装器

用法：
  easywork-skills install [--host claude,codex,cursor,opencode,agents|all] [--global] [--dir <项目根>]
  easywork-skills list

默认 --host all、项目级安装（--dir 缺省取 cwd）。幂等，重复安装覆盖同名场景。
宿主目录：${hostDirs}`)
}

/**
 * CLI 主入口（导出供测试进程内调用）；返回进程退出码（0 成功）。
 * @param argv 完整 argv（含 node 与脚本路径，与 process.argv 同形）
 */
export function run(argv: string[]): number {
  const args = argv.slice(2)
  const command = args.find((a) => !a.startsWith('--')) ?? 'install'
  const flags = new Set(args.filter((a) => a.startsWith('--')))
  const valueOf = (flag: string): string | undefined => {
    const i = args.indexOf(flag)
    return i >= 0 ? args[i + 1] : undefined
  }

  if (flags.has('--help') || flags.has('-h')) {
    printUsage()
    return 0
  }

  const payload = payloadDir()

  if (command === 'list') {
    for (const name of skillNames(payload)) {
      const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(
        readFileSync(join(payload, name, 'SKILL.md'), 'utf8'),
      )?.[1]
      const description = new RegExp('^description:\\s*(.*)$', 'm').exec(frontmatter ?? '')?.[1]
      console.log(`${name}  ${description?.trim() ?? ''}`)
    }
    return 0
  }

  if (command !== 'install') {
    console.error(`未知子命令 '${command}'`)
    printUsage()
    return 1
  }

  const hostFlag = valueOf('--host') ?? 'all'
  const global = flags.has('--global')
  const baseDir = resolve(valueOf('--dir') ?? process.cwd())
  const hosts = hostFlag === 'all' ? Object.keys(HOSTS) : hostFlag.split(',').map((s) => s.trim())

  for (const host of hosts) {
    const spec = HOSTS[host]
    if (!spec) {
      console.error(`未知宿主 '${host}'（可选：${Object.keys(HOSTS).join('/')} 或 all）`)
      return 1
    }
    const rel = global ? spec.global : spec.project
    const dest = global ? join(homedir(), rel.replace(/^~/, '')) : join(baseDir, rel)
    const written = installTo(payload, dest)
    console.log(`✓ ${spec.label} → ${written}（${skillNames(payload).length} 个场景）`)
  }
  console.log('完成。配 easywork-mcp 使用：EASYWORK_BROKER_URL 指向 broker 后注册 MCP server。')
  console.log('安装的 skills 文件未写入 git——按团队约定自行提交或加入 .gitignore。')
  return 0
}

// 作为可执行入口运行时执行（import 调用方拿 run() 做测试）
if (process.argv[1]) {
  try {
    if (realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
      process.exitCode = run(process.argv)
    }
  } catch {
    // argv[1] 不可 realpath（如宿主沙箱）——不作为入口执行
  }
}
