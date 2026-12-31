'use client'

import { Command } from 'cmdk'
import { Search } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

import type { Lang } from '@/lib/i18n'

type Group = 'docs' | 'tools' | 'skills' | 'pages'
interface Rec {
  id: string
  group: Group
  title: string
  meta?: string
  desc?: string
  text: string
  href: string
}
interface Idx {
  lang: string
  records: Rec[]
}

/** 索引构建期生成（public/search/index-<lang>.json），模块级缓存避免重复 fetch。 */
const cache: Partial<Record<Lang, Idx>> = {}

const GROUP_LABEL: Record<Group, { zh: string; en: string }> = {
  docs: { zh: '文档', en: 'Docs' },
  tools: { zh: '工具', en: 'Tools' },
  skills: { zh: '场景 Skills', en: 'Skills' },
  pages: { zh: '页面', en: 'Pages' },
}

/** 空查询时的快速跳转建议（本地常量，不依赖索引加载）。 */
const SUGGESTIONS: Record<Lang, Array<{ title: string; href: string }>> = {
  zh: [
    { title: '文档 · 安装 / 工具 / 场景 / FAQ', href: '/docs' },
    { title: '工具详情 · 44 个工具全量入参', href: '/docs#tool-details' },
    { title: '场景 Skills · 编排全文', href: '/skills' },
    { title: 'E2E 证据链上报', href: '/e2e' },
    { title: '首页', href: '/' },
  ],
  en: [
    { title: 'Docs · install / tools / scenes / FAQ', href: '/en/docs' },
    { title: 'Tool reference · all 44 tools', href: '/en/docs#tool-details' },
    { title: 'Skills · scene playbooks', href: '/en/skills' },
    { title: 'E2E evidence upload', href: '/en/e2e' },
    { title: 'Home', href: '/en/' },
  ],
}

function load(lang: Lang): Promise<Idx> {
  const hit = cache[lang]
  if (hit) return Promise.resolve(hit)
  return fetch(`/search/index-${lang}.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`index ${r.status}`)
      return r.json() as Promise<Idx>
    })
    .then((d) => {
      cache[lang] = d
      return d
    })
}

/** 子串排序搜索：title 命中权重高；全部 token 须命中（AND）；CJK 直比子串，无需分词。 */
function search(records: Rec[], q: string): Rec[] {
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return []
  const allIn = (s: string) => {
    const l = s.toLowerCase()
    return tokens.every((t) => l.includes(t))
  }
  const scored: Array<{ r: Rec; s: number }> = []
  for (const r of records) {
    const tl = r.title.toLowerCase()
    const xl = r.text.toLowerCase()
    if (!allIn(tl) && !allIn(xl)) continue
    let s = 0
    for (const t of tokens) {
      const i = tl.indexOf(t)
      if (i === 0) s += 6
      else if (i > 0) s += 4
      else if (xl.includes(t)) s += 1
    }
    scored.push({ r, s })
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, 24).map((x) => x.r)
}

/** 顶栏全局搜索：⌘K/Ctrl+K 唤起，惰性加载索引，结果分组深跳（文档锚点/工具表行/skills 文件）。 */
export function SiteSearch({ lang }: { lang: Lang }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState<Idx | null>(() => cache[lang] ?? null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (open && !idx && !failed) {
      load(lang)
        .then(setIdx)
        .catch(() => setFailed(true))
    }
  }, [open, idx, failed, lang])

  const results = useMemo(() => (idx && q.trim() ? search(idx.records, q) : []), [idx, q])
  const empty = q.trim() === ''
  // 组间按最高分排序（results 已按分数降序）：组序 = 该组最高分项的全局排名次序；每组截前 8。
  const groups = useMemo(() => {
    if (empty) {
      return [
        {
          gr: 'pages' as Group,
          items: SUGGESTIONS[lang].map((s): Rec => ({
            id: `goto:${s.href}`,
            group: 'pages' as const,
            title: s.title,
            meta: lang === 'zh' ? '页面' : 'Page',
            text: '',
            href: s.href,
          })),
        },
      ]
    }
    const order: Group[] = []
    const map = new Map<Group, Rec[]>()
    for (const r of results) {
      if (!map.has(r.group)) {
        map.set(r.group, [])
        order.push(r.group)
      }
      const list = map.get(r.group)!
      if (list.length < 8) list.push(r)
    }
    return order.map((gr) => ({ gr, items: map.get(gr)! }))
  }, [results, empty, lang])

  const go = (r: Rec) => {
    setOpen(false)
    setQ('')
    router.push(r.href)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={lang === 'zh' ? '全局搜索' : 'Search'}
        title={lang === 'zh' ? '全局搜索（⌘K）' : 'Search (⌘K)'}
        className="flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <Search className="size-3.5" />
        <kbd className="font-mono text-[10px] tracking-tight">⌘K</kbd>
      </button>
      <Command.Dialog
        shouldFilter={false}
        open={open}
        onOpenChange={(v) => {
          setOpen(v)
          if (!v) setQ('')
        }}
        label={lang === 'zh' ? '全局搜索' : 'Search'}
        overlayClassName="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]"
        contentClassName="fixed left-1/2 top-[16%] z-50 w-[min(620px,92vw)] -translate-x-1/2 overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-2xl outline-none"
      >
        <div className="flex items-center gap-2.5 border-b px-4">
          <Search className="size-4 flex-none text-muted-foreground" />
          <Command.Input
            value={q}
            onValueChange={setQ}
            placeholder={
              failed
                ? lang === 'zh'
                  ? '索引未生成（next build 后可用）'
                  : 'Index unavailable (run next build)'
                : lang === 'zh'
                  ? '搜索文档、工具、Skills…'
                  : 'Search docs, tools, skills…'
            }
            className="h-12 w-full bg-transparent text-[14px] outline-none placeholder:text-muted-foreground"
          />
        </div>
        <Command.List className="max-h-[340px] overflow-y-auto overscroll-contain p-2">
          {q.trim() !== '' && (
            <Command.Empty className="px-3 py-8 text-center text-[13px] text-muted-foreground">
              {lang === 'zh' ? '无匹配结果' : 'No results'}
            </Command.Empty>
          )}
          {groups.map(({ gr, items }) => (
            <Command.Group
              key={gr}
              heading={empty && gr === 'pages' ? (lang === 'zh' ? '快速跳转' : 'Quick links') : GROUP_LABEL[gr][lang]}
              className="px-1 py-1 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
            >
              {items.map((r) => (
                <Command.Item
                  key={r.id}
                  value={r.id}
                  onSelect={() => go(r)}
                  className="flex cursor-pointer flex-col gap-0.5 rounded-lg px-3 py-2 text-foreground data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"
                >
                  <span className="flex items-baseline gap-2">
                    <span className="truncate text-[13.5px] font-medium">{r.title}</span>
                    {r.meta && (
                      <span className="flex-none text-[11px] text-muted-foreground">{r.meta}</span>
                    )}
                  </span>
                  {r.desc && (
                    <span className="truncate text-[12px] leading-snug text-muted-foreground">
                      {r.desc}
                    </span>
                  )}
                </Command.Item>
              ))}
            </Command.Group>
          ))}
        </Command.List>
        <div className="border-t px-4 py-2 font-mono text-[11px] text-muted-foreground">
          ↑↓ {lang === 'zh' ? '选择' : 'select'} · ↵ {lang === 'zh' ? '打开' : 'open'} · esc{' '}
          {lang === 'zh' ? '关闭' : 'close'}
        </div>
      </Command.Dialog>
    </>
  )
}
