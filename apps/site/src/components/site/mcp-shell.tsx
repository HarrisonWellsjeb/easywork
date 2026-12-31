import Link from 'next/link'

import { McpChapterContent, MCP_CHAPTERS } from '@/components/site/docs'
import { ScrollTopOnNavigate } from '@/components/site/scroll-top-on-nav'
import { SiteFooter } from '@/components/site/site-footer'
import { SiteNav } from '@/components/site/site-nav'
import type { Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'

function chapterIndex(slug?: string): number {
  if (!slug) return 0
  const i = MCP_CHAPTERS.findIndex((c) => c.slug === slug)
  return i < 0 ? 0 : i
}

/** 左侧留白区章节列表（静态，不随正文滚动；对称右留白保证正文列页面居中）。 */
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

/**
 * MCP 文档章节页壳（应用壳布局）：顶栏/标题带/章节列表全静态，仅正文列（含页脚）滚动。
 * ≥1360px 时左右对称留白放章节列表，正文列页面居中；窄屏隐藏列表、正文全宽居中。
 */
export function McpChapterShell({ lang, slug }: { lang: Lang; slug?: string }) {
  const zh = lang === 'zh'
  const idx = chapterIndex(slug)
  const ch = MCP_CHAPTERS[idx]
  const gutter = 'hidden min-[1360px]:block w-[calc(50%-584px)] shrink-0'
  return (
    <>
      <SiteNav lang={lang} current="mcp" />
      <ScrollTopOnNavigate />
      <main className="mt-13 flex h-[calc(100dvh-52px)]">
        <div className={cn('pt-6', gutter)}>
          <div className="flex justify-end pr-12">
            <ChapterList current={ch.slug} lang={lang} />
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="shrink-0 border-b">
            <div className="mx-auto w-full max-w-[768px] px-6 pb-5 pt-6">
              <p className="mb-1 font-mono text-[12px] text-muted-foreground">
                MCP · {String(idx + 1).padStart(2, '0')} / {String(MCP_CHAPTERS.length).padStart(2, '0')}
              </p>
              <h1 className="text-[30px] font-bold tracking-tight">{zh ? ch.zh : ch.en}</h1>
            </div>
          </header>
          <div id="mcp-scroll" className="min-h-0 flex-1 overflow-y-auto">
            <article className="mx-auto w-full max-w-[768px] px-6 pb-16 pt-8 [&>h2:first-of-type]:sr-only">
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
              <div className="mt-12 grid grid-cols-2 gap-3 border-t pt-5 max-md:grid-cols-1">
                {idx > 0 ? (
                  <Link
                    href={`/mcp/${MCP_CHAPTERS[idx - 1].slug}`}
                    className="rounded-xl border px-4 py-3 transition-colors hover:border-foreground/30"
                  >
                    <span className="block text-[11px] text-muted-foreground">
                      ← {zh ? '上一节' : 'Previous'}
                    </span>
                    <span className="mt-0.5 block text-[14px] font-medium">
                      {zh ? MCP_CHAPTERS[idx - 1].zh : MCP_CHAPTERS[idx - 1].en}
                    </span>
                  </Link>
                ) : (
                  <span />
                )}
                {idx < MCP_CHAPTERS.length - 1 ? (
                  <Link
                    href={`/mcp/${MCP_CHAPTERS[idx + 1].slug}`}
                    className="rounded-xl border px-4 py-3 text-right transition-colors hover:border-foreground/30"
                  >
                    <span className="block text-[11px] text-muted-foreground">
                      {zh ? '下一节' : 'Next'} →
                    </span>
                    <span className="mt-0.5 block text-[14px] font-medium">
                      {zh ? MCP_CHAPTERS[idx + 1].zh : MCP_CHAPTERS[idx + 1].en}
                    </span>
                  </Link>
                ) : (
                  <span />
                )}
              </div>
            </article>
            <SiteFooter lang={lang} />
          </div>
        </div>
        <div className={gutter} aria-hidden />
      </main>
    </>
  )
}
