/**
 * gen-skills-docs.ts — 从仓库根 skills/ 目录生成文档页「场景 skills」数据。
 *
 * 每个场景目录 <name>/SKILL.md（Agent Skills 开放标准：frontmatter
 * name / description / metadata.required-tools + markdown 正文）与目录内
 * 其余 *.md（如 REPORT_SCHEMA.md）原样输出为 apps/site/src/generated/skills.json，
 * 站点构建时直接渲染 markdown，与 guide_flow 下发正文同源。
 */
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

type SkillExtra = { file: string; body: string }
/** 场景目录顶层条目（文件树按真实目录渲染，含 scripts/references 等非预览条目）。 */
type SkillEntry = { name: string; type: 'dir' | 'file' }
type SkillDoc = {
  name: string
  description: string
  requiredTools: string[]
  body: string
  /** SKILL.md 原文（含 frontmatter），供「源文件」视图。 */
  raw: string
  extras: SkillExtra[]
  entries: SkillEntry[]
}
type SkillsJson = { contract: { body: string }; skills: SkillDoc[] }

/** 最小 frontmatter 解析：只认顶层 name / description 与 metadata.required-tools；值可带引号。 */
function parseSkillMd(md: string): {
  name: string
  description: string
  requiredTools: string[]
  body: string
} {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(md)
  if (!m) return { name: '', description: '', requiredTools: [], body: md }
  const [, fm, body] = m
  let name = ''
  let description = ''
  let requiredTools: string[] = []
  let inMetadata = false
  for (const raw of fm.split(/\r?\n/)) {
    if (!raw.trim()) continue
    const nested = /^ {2}([^:\s]+):\s*(.*)$/.exec(raw)
    const top = nested ? null : /^([^:\s]+):\s*(.*)$/.exec(raw)
    if (top) {
      const [, k, v] = top
      const key = k.trim()
      inMetadata = key === 'metadata' && v === ''
      const val = v.replace(/^['"]|['"]$/g, '')
      if (key === 'name') name = val
      if (key === 'description') description = val
    } else if (nested && inMetadata && nested[1] === 'required-tools') {
      requiredTools = nested[2]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    } else if (!raw.startsWith(' ') && !raw.startsWith('\t')) {
      inMetadata = false
    }
  }
  return { name, description, requiredTools, body }
}

const __dirname = dirname(fileURLToPath(import.meta.url))
const skillsDir = join(__dirname, '..', '..', '..', 'skills')
const outPath = join(__dirname, '..', 'src', 'generated', 'skills.json')

const skills: SkillDoc[] = []
for (const ent of readdirSync(skillsDir, { withFileTypes: true })) {
  if (!ent.isDirectory()) continue
  const dir = join(skillsDir, ent.name)
  const md = readFileSync(join(dir, 'SKILL.md'), 'utf8')
  const { name, description, requiredTools, body } = parseSkillMd(md)
  const entries: SkillEntry[] = readdirSync(dir, { withFileTypes: true })
    .sort((a, b) =>
      a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1,
    )
    .map((e) => ({ name: e.name, type: e.isDirectory() ? 'dir' : 'file' }))
  const extras: SkillExtra[] = readdirSync(dir)
    .filter((f) => f.endsWith('.md') && f !== 'SKILL.md')
    .sort()
    .map((f) => ({ file: f, body: readFileSync(join(dir, f), 'utf8') }))
  skills.push({ name: name || ent.name, description, requiredTools, body, raw: md, extras, entries })
}
skills.sort((a, b) => a.name.localeCompare(b.name))

const json: SkillsJson = {
  contract: { body: readFileSync(join(skillsDir, 'TOOL_CONTRACT.md'), 'utf8') },
  skills,
}
mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, `${JSON.stringify(json, null, 2)}\n`)
console.log(`gen-skills-docs: ${skills.length} skills -> ${outPath}`)
console.error(
  skills.map((s) => `${s.name}=${s.body.length}B${s.extras.length ? `+${s.extras.length}md` : ''}`).join(' '),
)
