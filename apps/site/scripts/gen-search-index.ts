#!/usr/bin/env node
/**
 * 全局搜索索引生成器（next build 之后、docker 之前运行）。
 *
 * 数据同源：docs 分节从预渲染 HTML（.next/server/app/*.html）按 H2 锚点提取；
 * tools/skills 直接吃构建期生成的 generated/*.json（与页面渲染同一份数据）。
 * 产物 public/search/index-{zh,en}.json（gitignore，不入库）。
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(SITE, 'public', 'search')

type Group = 'docs' | 'tools' | 'skills' | 'pages'
interface Rec {
  id: string
  group: Group
  title: string
  meta?: string
  text: string
  href: string
}

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
  '&nbsp;': ' ',
  '&mdash;': '—',
  '&middot;': '·',
  '&hellip;': '…',
}

function stripHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&[a-zA-Z]+;/g, (m) => ENTITIES[m] ?? ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** markdown 降级为可搜文本：去围栏/标记符，保内容。 */
function stripMd(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```\w*\n?/g, ' '))
    .replace(/[`*#>|]/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

interface Head {
  level: string
  id?: string
  title: string
  start: number
  end: number
}

/** 从预渲染 HTML 按 H2 锚点切节（H3 无 id，折叠进所属 H2）。 */
function docSections(html: string, base: string, lang: 'zh' | 'en'): Rec[] {
  const main = /<main[\s\S]*<\/main>/.exec(html)?.[0] ?? html
  const clean = main.replace(/<script[\s\S]*?<\/script>/g, '')
  const heads: Head[] = [...clean.matchAll(/<h([23])\b([^>]*)>([\s\S]*?)<\/h\1>/g)].map((m) => ({
    level: m[1],
    id: /id="([^"]+)"/.exec(m[2])?.[1],
    title: stripHtml(m[3]),
    start: m.index ?? 0,
    end: (m.index ?? 0) + m[0].length,
  }))
  const recs: Rec[] = []
  for (let i = 0; i < heads.length; i++) {
    const h = heads[i]
    if (h.level !== '2' || !h.id) continue
    const body = stripHtml(clean.slice(h.end, heads[i + 1]?.start ?? clean.length)).slice(0, 1600)
    recs.push({
      id: `doc:${h.id}`,
      group: 'docs',
      title: h.title,
      meta: lang === 'zh' ? '文档' : 'Docs',
      text: `${h.title} ${body}`,
      href: `${base}#${h.id}`,
    })
  }
  return recs
}

const DOM_LABEL: Record<string, { zh: string; en: string }> = {
  teambition: { zh: 'Teambition', en: 'Teambition' },
  gitlab: { zh: 'GitLab', en: 'GitLab' },
  review: { zh: '评审门禁', en: 'Review' },
  figma: { zh: 'Figma', en: 'Figma' },
  dingtalk: { zh: '钉钉', en: 'DingTalk' },
  ops: { zh: '运维', en: 'Ops' },
  e2e: { zh: 'e2e 证据链', en: 'e2e evidence' },
  guide: { zh: '编排指南', en: 'Orchestration' },
}

/** 44 工具：名称/描述/入参全文，href 深跳到 docs.tsx 工具表行锚点 tool-<name>。 */
function toolRecs(lang: 'zh' | 'en'): Rec[] {
  const details = JSON.parse(readFileSync(join(SITE, 'src/generated/tool-details.json'), 'utf8')) as Record<
    string,
    Array<{ name: string; description: string; params: Array<{ name: string; type: string; description?: string }> }>
  >
  const base = lang === 'zh' ? '/docs#tool-' : '/en/docs#tool-'
  const recs: Rec[] = []
  for (const [dom, tools] of Object.entries(details)) {
    for (const t of tools) {
      const params = t.params
        .map((p) => `${p.name} ${p.type}${p.description ? ` ${p.description}` : ''}`)
        .join(' ')
      recs.push({
        id: `tool:${t.name}`,
        group: 'tools',
        title: t.name,
        meta: DOM_LABEL[dom]?.[lang] ?? dom,
        text: `${t.name} ${t.description} ${params}`,
        href: `${base}${t.name}`,
      })
    }
  }
  return recs
}

/** 6 场景（描述 + 编排正文）+ TOOL_CONTRACT 工具契约。 */
function skillRecs(lang: 'zh' | 'en'): Rec[] {
  const data = JSON.parse(readFileSync(join(SITE, 'src/generated/skills.json'), 'utf8')) as {
    contract: unknown
    skills: Array<{ name: string; description: string; body: string }>
  }
  const base = lang === 'zh' ? '/skills' : '/en/skills'
  const recs: Rec[] = data.skills.map((s) => ({
    id: `skill:${s.name}`,
    group: 'skills',
    title: s.name,
    meta: lang === 'zh' ? '场景 SKILL.md' : 'Scene SKILL.md',
    text: `${s.name} ${s.description} ${stripMd(s.body)}`.slice(0, 1600),
    href: `${base}/${s.name}/SKILL.md`,
  }))
  const c = data.contract
  const ctext =
    typeof c === 'string'
      ? c
      : typeof c === 'object' && c !== null && 'body' in c && typeof c.body === 'string'
        ? c.body
        : ''
  if (ctext) {
    recs.push({
      id: 'skills:contract',
      group: 'skills',
      title: 'TOOL_CONTRACT.md',
      meta: lang === 'zh' ? '工具契约' : 'Tool contract',
      text: stripMd(ctext).slice(0, 1600),
      href: `${base}/TOOL_CONTRACT.md`,
    })
  }
  return recs
}

function pageRecs(lang: 'zh' | 'en'): Rec[] {
  const zh = lang === 'zh'
  return (
    [
      { title: zh ? '首页 · 研发协作，agent 全链路' : 'Home · agents across the full R&D chain', href: zh ? '/' : '/en/' },
      { title: zh ? '文档 · 安装/工具/场景/FAQ' : 'Docs · install/tools/scenes/FAQ', href: zh ? '/docs' : '/en/docs' },
      { title: zh ? 'E2E 证据链上报' : 'E2E evidence upload', href: zh ? '/e2e' : '/en/e2e' },
      { title: zh ? '场景 Skills 总览' : 'Skills overview', href: zh ? '/skills' : '/en/skills' },
    ] as Array<{ title: string; href: string }>
  ).map((p) => ({
    id: `page:${p.href}`,
    group: 'pages' as const,
    title: p.title,
    meta: zh ? '页面' : 'Page',
    text: p.title,
    href: p.href,
  }))
}

function main(): void {
  const zhHtml = readFileSync(join(SITE, '.next/server/app/docs.html'), 'utf8')
  const enHtml = readFileSync(join(SITE, '.next/server/app/en/docs.html'), 'utf8')
  const out = { zh: [...docSections(zhHtml, '/docs', 'zh')], en: [...docSections(enHtml, '/en/docs', 'en')] }
  for (const lang of ['zh', 'en'] as const) {
    const records = [...out[lang], ...toolRecs(lang), ...skillRecs(lang), ...pageRecs(lang)]
    const file = join(OUT, `index-${lang}.json`)
    mkdirSync(OUT, { recursive: true })
    writeFileSync(file, JSON.stringify({ lang, records }))
    const groups = records.reduce<Record<string, number>>((a, r) => ({ ...a, [r.group]: (a[r.group] ?? 0) + 1 }), {})
    console.log(
      `gen-search-index: ${lang} ${records.length} records (${Object.entries(groups)
        .map(([g, n]) => `${g}=${n}`)
        .join(' ')}) -> ${file} ${(writeFileSync.length, '')}${Math.round(
        JSON.stringify({ lang, records }).length / 1024,
      )}KB`,
    )
  }
}

main()
