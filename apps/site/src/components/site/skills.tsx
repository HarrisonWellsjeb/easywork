import { FileText, Folder } from 'lucide-react'
import Link from 'next/link'

import { FileView } from '@/components/site/file-view'
import { highlightCode, Markdown } from '@/components/site/markdown'
import skillsJson from '@/generated/skills.json'
import { cn } from '@/lib/utils'

type SkillEntry = { name: string; type: 'dir' | 'file' }
type SkillDoc = {
  name: string
  description: string
  requiredTools: string[]
  body: string
  /** SKILL.md 原文（含 frontmatter），供「源文件」视图。 */
  raw: string
  extras: Array<{ file: string; body: string }>
  /** 场景目录顶层条目（真实目录结构，scripts/references 等非预览条目仅陈列）。 */
  entries: SkillEntry[]
}
/** 构建期从仓库 skills/ 生成（gen-skills-docs）：契约 + 每场景 SKILL.md 原文。 */
const SKILLS = skillsJson as { contract: { body: string }; skills: SkillDoc[] }

type FileEntry = { slug: string[]; label: string; dir: string | null }

/** skills/ 文件清单：根 TOOL_CONTRACT.md + 各场景 SKILL.md + 场景目录内其余 md。 */
export const SKILL_FILES: FileEntry[] = [
  { slug: ['TOOL_CONTRACT.md'], label: 'TOOL_CONTRACT.md', dir: null },
  ...SKILLS.skills.flatMap((s) => [
    { slug: [s.name, 'SKILL.md'], label: 'SKILL.md', dir: s.name },
    ...s.extras.map((e) => ({ slug: [s.name, e.file], label: e.file, dir: s.name })),
  ]),
]

/** 文件路径 → 页面路由（zh /skills/...，en /en/skills/...；空 slug 为根）。 */
export function skillHref(lang: 'zh' | 'en', slug: string[]): string {
  const base = lang === 'zh' ? '/skills' : '/en/skills'
  return slug.length === 0 ? base : `${base}/${slug.map(encodeURIComponent).join('/')}`
}

/** 预览视图顶部的 frontmatter 结构（解析后字段，非 yaml 原文）。 */
type Fm = { name: string; description: string; requiredTools: string[] }

/** slug → 文件内容；未知路径回退根（TOOL_CONTRACT）。 */
function resolve(slug: string[]): { body: string; raw: string; fm?: Fm } {
  if (slug.length === 2) {
    const skill = SKILLS.skills.find((s) => s.name === slug[0])
    if (skill) {
      if (slug[1] === 'SKILL.md')
        return {
          body: skill.body,
          raw: skill.raw,
          fm: { name: skill.name, description: skill.description, requiredTools: skill.requiredTools },
        }
      const extra = skill.extras.find((e) => e.file === slug[1])
      if (extra) return { body: extra.body, raw: extra.body }
    }
  }
  return { body: SKILLS.contract.body, raw: SKILLS.contract.body }
}

/**
 * frontmatter 属性行（Linear 式）：hairline 分隔的键值行，无网格边框、无底色块。
 * 键 mono 灰（quiet label），工具名为 mono 逗号文本（机器事实），值列换行不溢出。
 */
function FrontmatterRows({ fm }: { fm: Fm }) {
  const key = 'font-mono text-[11.5px] leading-5 text-muted-foreground'
  return (
    <dl className="mb-4 divide-y divide-border border-b border-border">
      <div className="grid gap-x-5 gap-y-0.5 py-2 sm:grid-cols-[160px_1fr]">
        <dt className={key}>name</dt>
        <dd className="m-0 font-mono text-[12.5px] font-medium leading-5 text-foreground">
          {fm.name}
        </dd>
      </div>
      <div className="grid gap-x-5 gap-y-0.5 py-2 sm:grid-cols-[160px_1fr]">
        <dt className={key}>description</dt>
        <dd className="m-0 text-[13px] leading-relaxed text-muted-foreground">{fm.description}</dd>
      </div>
      {fm.requiredTools.length > 0 && (
        <div className="grid gap-x-5 gap-y-0.5 py-2 sm:grid-cols-[160px_1fr]">
          <dt className={key}>required-tools</dt>
          <dd className="m-0 font-mono text-[12px] leading-relaxed text-muted-foreground">
            {fm.requiredTools.join(', ')}
          </dd>
        </div>
      )}
    </dl>
  )
}


function FileRow({
  lang,
  file,
  indent,
  activePath,
}: {
  lang: 'zh' | 'en'
  file: FileEntry
  indent: 0 | 1
  activePath: string
}) {
  const path = file.slug.join('/')
  const isActive = path === activePath
  return (
    <Link
      href={skillHref(lang, file.slug)}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'flex items-center gap-1.5 rounded-md py-1 font-mono text-[12.5px] transition-colors',
        indent === 0 ? 'pl-2.5' : 'pl-[38px]',
        isActive
          ? 'bg-muted font-medium text-foreground'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      <FileText className="size-3 shrink-0 opacity-70" aria-hidden />
      {file.label}
    </Link>
  )
}

/** 目录条目行：非预览条目（scripts/references 等）仅陈列，md 文件经 FileRow 可点入。 */
function EntryRow({ entry }: { entry: SkillEntry }) {
  return (
    <div
      className="flex items-center gap-1.5 rounded-md py-1 pl-[38px] pr-2 font-mono text-[12px] text-muted-foreground"
    >
      {entry.type === 'dir' ? (
        <Folder className="size-3 shrink-0 opacity-70" aria-hidden />
      ) : (
        <FileText className="size-3 shrink-0 opacity-70" aria-hidden />
      )}
      {entry.name}
    </div>
  )
}

/**
 * Skills 页：左侧文件树 + 右侧文件视图（预览 / 源文件切换）。
 * 全部在构建期渲染：frontmatter 与源文件经 shiki 高亮为静态 HTML，客户端零解析。
 */
export async function Skills({ lang, slug }: { lang: 'zh' | 'en'; slug: string[] }) {
  const en = lang === 'en'
  const activePath = slug.length > 0 ? slug.join('/') : 'TOOL_CONTRACT.md'
  const resolved = resolve(slug)
  const parts = slug.length > 0 ? slug : ['TOOL_CONTRACT.md']
  const rawHtml = await highlightCode(resolved.raw, 'markdown')
  const contractFile: FileEntry = { slug: ['TOOL_CONTRACT.md'], label: 'TOOL_CONTRACT.md', dir: null }
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-8">
      <div className="grid grid-cols-[200px_minmax(0,1fr)] items-start gap-10 max-md:grid-cols-1">
        <nav
          aria-label={en ? 'Skill files' : 'skills 文件'}
          className="sticky top-[76px] grid gap-px self-start overflow-y-auto pb-2 max-h-[calc(100vh-100px)] max-md:static"
        >
          <div className="flex items-center gap-1.5 px-2.5 pb-1.5 text-[12.5px] font-semibold">
            <Folder className="size-3.5 text-muted-foreground" aria-hidden />
            skills/
          </div>
          <FileRow lang={lang} file={contractFile} indent={0} activePath={activePath} />
          {SKILLS.skills.map((s) => {
            // 严格还原目录：文件夹行 + 真实条目（md 可点入，scripts/references 等仅陈列）
            const renderable = (entry: SkillEntry): FileEntry | null => {
              if (entry.type !== 'file') return null
              if (entry.name === 'SKILL.md')
                return { slug: [s.name, 'SKILL.md'], label: entry.name, dir: s.name }
              const extra = s.extras.find((e) => e.file === entry.name)
              return extra ? { slug: [s.name, entry.name], label: entry.name, dir: s.name } : null
            }
            return (
              <div key={s.name}>
                <div className="flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-[12.5px] text-muted-foreground">
                  <Folder className="size-3 shrink-0 opacity-70" aria-hidden />
                  {s.name}/
                </div>
                {s.entries.map((entry) => {
                  const file = renderable(entry)
                  return file ? (
                    <FileRow
                      key={entry.name}
                      lang={lang}
                      file={file}
                      indent={1}
                      activePath={activePath}
                    />
                  ) : (
                    <EntryRow key={entry.name} entry={entry} />
                  )
                })}
              </div>
            )
          })}
        </nav>

        <main className="min-w-0">
          <div className="overflow-hidden rounded-xl border bg-card">
            <FileView
              labels={en ? ['Code', 'Preview'] : ['源文件', '预览']}
              breadcrumb={
                <nav
                  aria-label={en ? 'File path' : '文件路径'}
                  className="flex min-w-0 items-center gap-1 overflow-x-auto font-mono text-[12px] text-muted-foreground"
                >
                  <Link href={skillHref(lang, [])} className="hover:text-foreground">
                    skills
                  </Link>
                  {parts.map((p, i) => {
                    const isLast = i === parts.length - 1
                    return (
                      <span key={i} className="flex items-center gap-1">
                        <span className="text-border">/</span>
                        {isLast ? (
                          <span className="text-foreground">{p}</span>
                        ) : (
                          <Link
                            href={skillHref(lang, parts.slice(0, i + 1))}
                            className="hover:text-foreground"
                          >
                            {p}
                          </Link>
                        )}
                      </span>
                    )
                  })}
                </nav>
              }
              preview={
                <>
                  {resolved.fm && <FrontmatterRows fm={resolved.fm} />}
                  <Markdown doc={resolved.body} en={en} />
                </>
              }
              raw={
                <div
                  className="shiki-lines max-w-[760px] overflow-x-auto font-mono text-[12.5px]"
                  dangerouslySetInnerHTML={{ __html: rawHtml }}
                />
              }
            />
          </div>
        </main>
      </div>
    </div>
  )
}
