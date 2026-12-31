import Link from 'next/link'

import { McpChapterContent, MCP_CHAPTERS } from '@/components/site/docs'
import { SiteFooter } from '@/components/site/site-footer'
import { SiteNav } from '@/components/site/site-nav'
import type { Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'

function chapterIndex(slug?: string): number {
  if (!slug) return 0
  const i = MCP_CHAPTERS.findIndex((c) => c.slug === slug)
  return i < 0 ? 0 : i
}

/** 左侧章节列表：sticky，当前章高亮。 */
function ChapterList({ current, lang }: { current: string; lang: Lang }) {
  return (
    <nav aria-label={lang === 'zh' ? '章节' : 'Chapters'} className="flex w-full flex-col gap-0.5">
      {MCP_CHAPTERS.map((c, i) => (
        <Link
          key={c.slug}
          href={`/mcp/${c.slug}`}
          aria-current={c.slug === current ? 'page' : undefined}
          className={cn(
            'rounded-lg px-2.5 py-1.5 text-[13px]',
            c.slug === current
              ? 'bg-accent font-medium text-accent-foreground'
              : 'text-muted-foreground transition-colors hover:text-foreground',
          )}
        >
          <span className="mr-1.5 font-mono text-[11px]">{String(i + 1).padStart(2, '0')}</span>
          {lang === 'zh' ? c.zh : c.en}
        </Link>
      ))}
    </nav>
  )
}

/** 底部上一节 / 下一节。 */
function PrevNext({ idx, lang }: { idx: number; lang: Lang }) {
  const zh = lang === 'zh'
  const prev = idx > 0 ? MCP_CHAPTERS[idx - 1] : null
  const next = idx < MCP_CHAPTERS.length - 1 ? MCP_CHAPTERS[idx + 1] : null
  return (
    <div className="mt-12 grid grid-cols-2 gap-3 border-t pt-5 max-md:grid-cols-1">
      {prev ? (
        <Link
          href={`/mcp/${prev.slug}`}
          className="rounded-xl border px-4 py-3 transition-colors hover:border-foreground/30"
        >
          <span className="block text-[11px] text-muted-foreground">← {zh ? '上一节' : 'Previous'}</span>
          <span className="mt-0.5 block text-[14px] font-medium">{zh ? prev.zh : prev.en}</span>
        </Link>
      ) : (
        <span />
      )}
      {next ? (
        <Link
          href={`/mcp/${next.slug}`}
          className="rounded-xl border px-4 py-3 text-right transition-colors hover:border-foreground/30"
        >
          <span className="block text-[11px] text-muted-foreground">{zh ? '下一节' : 'Next'} →</span>
          <span className="mt-0.5 block text-[14px] font-medium">{zh ? next.zh : next.en}</span>
        </Link>
      ) : (
        <span />
      )}
    </div>
  )
}

/** MCP 文档章节页壳：面包屑 + 左章节列表 + 正文 + GitHub 注脚 + 上一节/下一节。 */
export function McpChapterShell({ lang, slug }: { lang: Lang; slug?: string }) {
  const zh = lang === 'zh'
  const idx = chapterIndex(slug)
  const ch = MCP_CHAPTERS[idx]
  return (
    <>
      <SiteNav lang={lang} current="mcp" />
      <main className="pt-13">
        <header className="border-b">
          <div className="mx-auto w-full max-w-[768px] px-6 pb-5 pt-12">
            <p className="mb-1 font-mono text-[12px] text-muted-foreground">
              MCP · {String(idx + 1).padStart(2, '0')} / {String(MCP_CHAPTERS.length).padStart(2, '0')}
            </p>
            <h1 className="text-[30px] font-bold tracking-tight">{zh ? ch.zh : ch.en}</h1>
          </div>
        </header>
        {/* 章节列表：≥1360px 挂正文列左侧留白区（-240px），sticky 钉住——滚动时列表不动、正文滚动，页尾自然释放 */}
        <div className="relative mx-auto w-full max-w-[768px] px-6 pb-16 pt-8">
          <div className="absolute top-8 -left-[240px] hidden h-full w-[184px] min-[1360px]:block">
            <div className="sticky top-24">
              <ChapterList current={ch.slug} lang={lang} />
            </div>
          </div>
          <article className="min-w-0 [&>h2:first-of-type]:sr-only">
            <McpChapterContent slug={ch.slug} lang={lang} />
            <p className="mt-10 text-[13px] text-muted-foreground">
              {zh ? '更多实现细节见 GitHub 仓库：' : 'Implementation details in the GitHub repo: '}
              <a
                href="https://github.com/HarrisonWellsjeb/easywork"
                target="_blank"
                rel="noopener"
                className="text-link hover:underline"
              >
                HarrisonWellsjeb/easywork
              </a>
              {' · npm: '}
              <a
                href="https://www.npmjs.com/package/easywork-mcp"
                target="_blank"
                rel="noopener"
                className="text-link hover:underline"
              >
                easywork-mcp
              </a>
            </p>
            <PrevNext idx={idx} lang={lang} />
          </article>
        </div>
      </main>
      <SiteFooter lang={lang} />
    </>
  )
}
