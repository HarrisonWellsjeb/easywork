/**
 * skills 约定加载器：仓库根 skills/ 是场景编排的唯一正文来源（一场景一 SKILL.md，
 * Agent Skills 开放标准格式，见 skills/TOOL_CONTRACT.md）。MCP 侧在此聚合：
 *   - loadSkills()/getSkill()：guide_flow 工具按名取全文（tools 是唯一全宿主必达通道）
 *   - buildInstructions()：initialize instructions 只放索引——宿主对 instructions 普遍
 *     截断（Claude Code 4096 / Grok ~2048 字符），全文绝不能压在 instructions 里
 *   - fullGuideText()：orchestration://guide resource 全文（第二通道）
 * 路径解析：产物态 dist/skills（build 时拷入）；开发态（src/）向上三级到仓库根 skills/。
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export interface SkillDef {
  name: string
  description: string
  requiredTools: string[]
  body: string
}

const __dirname = dirname(fileURLToPath(import.meta.url))

/** 定位 skills 约定目录（以 TOOL_CONTRACT.md 为标志，防误命中同名目录）。 */
function resolveSkillsDir(): string {
  const candidates = [join(__dirname, 'skills'), join(__dirname, '..', '..', '..', 'skills')]
  for (const dir of candidates) {
    if (existsSync(join(dir, 'TOOL_CONTRACT.md'))) return dir
  }
  throw new Error('未找到 skills 约定目录（应含 TOOL_CONTRACT.md）')
}

/**
 * 解析 SKILL.md：frontmatter 限定为两级——顶层 name/description + metadata.required-tools
 * （逗号分隔工具名列表），正文为 markdown。name 与目录名一致性由 loadSkills 校验。
 */
function parseSkillMarkdown(md: string): {
  description: string
  requiredTools: string[]
  body: string
} {
  const matched = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(md)
  if (!matched) throw new Error('SKILL.md 缺 frontmatter（--- name/description/metadata ---）')
  let description = ''
  let requiredTools: string[] = []
  let inMetadata = false
  for (const line of matched[1].split(/\r?\n/)) {
    if (/^\S/.test(line)) {
      inMetadata = /^metadata:/.test(line)
      const top = /^(?:name|description):\s*(.*)$/.exec(line)
      if (top?.[1] && line.startsWith('description:')) description = top[1].trim()
      continue
    }
    if (inMetadata) {
      const nested = /^\s+required-tools:\s*(.*)$/.exec(line)
      if (nested)
        requiredTools = nested[1]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
    }
  }
  return { description, requiredTools, body: matched[2].trim() }
}

let cache: SkillDef[] | null = null

/** 加载全部 skills（按 name 排序保证稳定）；frontmatter name 必须与目录名一致。 */
export function loadSkills(): SkillDef[] {
  if (cache) return cache
  const dir = resolveSkillsDir()
  cache = readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(dir, e.name, 'SKILL.md')))
    .map((e) => {
      const parsed = parseSkillMarkdown(readFileSync(join(dir, e.name, 'SKILL.md'), 'utf8'))
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(e.name)) {
        throw new Error(
          `skill 目录名 ${e.name} 不符合 Agent Skills 命名约束（小写字母/数字/连字符，≤64）`,
        )
      }
      if (!parsed.description) throw new Error(`${e.name}/SKILL.md 缺 description`)
      if (parsed.requiredTools.length === 0)
        throw new Error(`${e.name}/SKILL.md 缺 metadata.required-tools`)
      return { name: e.name, ...parsed }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
  if (cache.length === 0) throw new Error('skills 约定目录为空：至少需要一个 <name>/SKILL.md')
  return cache
}

/** 按名取单个 skill；未知名抛错并附可用清单（guide_flow 工具直接透传该错误）。 */
export function getSkill(name: string): SkillDef {
  const skill = loadSkills().find((s) => s.name === name)
  if (!skill) {
    throw new Error(
      `未知场景 '${name}'，可用：${loadSkills()
        .map((s) => s.name)
        .join(', ')}`,
    )
  }
  return skill
}

/**
 * initialize instructions：只放场景索引与通用约定（目标 <2000 字符，规避宿主截断）。
 * 全文必达通道是 guide_flow 工具；resource 是第二通道。
 */
export function buildInstructions(): string {
  const flows = loadSkills()
    .map((s) => `- ${s.name}：${s.description}`)
    .join('\n')
  return [
    'easywork 原子工具集（teambition tb_* / gitlab gl_* / figma figma_* / 钉钉 dingtalk_* / 门禁 review_check_report / 运维 deploy_queryx），各工具独立可用。跨工具场景编排遵循 skills 约定，下方索引仅一句话，执行任一场景前先用 guide_flow 工具取该场景完整编排：',
    '',
    flows,
    '',
    '通用约定：',
    '- guide_flow(name) 返回单个场景完整编排（工具顺序、参数取值、留痕格式、产物路径）；不传 name 列出全部场景。本工具与场景编排之间无隐式依赖，流程由宿主 agent 决定。',
    '- 各平台工具返回鉴权失败 → 调对应 *_login 工具（http 模式两步式：把返回的 authorizeUrl 给用户在浏览器打开完成授权，之后携带 loginId 再次调用确认；stdio 模式单步自动完成）。',
    '- MR 标题必须含全部关联任务短编号（空格分隔；部署了状态联动组件时，MR 合并后按标题自动流转对应任务）。',
  ].join('\n')
}

/** orchestration://guide resource 全文：全部场景拼接（人类可读 / 支持资源的宿主按需读）。 */
export function fullGuideText(): string {
  const parts = loadSkills().map((s) => `## ${s.name}\n\n${s.description}\n\n${s.body}`)
  return `# easywork 工具编排指南（skills 约定全文）\n\n约定与实现分离：工具契约见 skills/TOOL_CONTRACT.md。\n\n${parts.join('\n\n')}\n`
}
