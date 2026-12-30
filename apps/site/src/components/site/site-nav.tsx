'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { useTheme } from 'next-themes'
import { ArrowUpRight, Moon, Sun } from 'lucide-react'

import { Button } from '@/components/ui/button'
import type { Lang } from '@/lib/i18n'

/** 站点顶栏（营销/管理台共用）：品牌 + 导航 + 语言 + 主题切换（跟随系统，点击固定）。 */
export function SiteNav({ lang, current }: { lang: Lang; current: 'home' | 'e2e' | 'docs' }) {
  const { resolvedTheme, setTheme } = useTheme()

  // en 页面对读屏器/翻译工具声明 lang（root layout 固定 zh-CN，这里按语言覆盖）
  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN'
  }, [lang])
  const t = {
    scenes: lang === 'zh' ? '场景' : 'Scenes',
    e2e: 'e2e',
    setup: lang === 'zh' ? '接入' : 'Setup',
    docs: lang === 'zh' ? '文档' : 'Docs',
    toggleTheme: lang === 'zh' ? '切换深浅主题' : 'Toggle theme',
  }
  const home = lang === 'zh' ? '/' : '/en/'
  const e2e = lang === 'zh' ? '/e2e' : '/en/e2e'
  const docs = lang === 'zh' ? '/docs' : '/en/docs'

  // 语言切换保持当前页上下文（首页锚点回到对方首页顶部）
  const switchHref = current === 'e2e' ? (lang === 'zh' ? '/en/e2e' : '/e2e') : current === 'docs' ? (lang === 'zh' ? '/en/docs' : '/docs') : lang === 'zh' ? '/en/' : '/'
  const links: Array<{ href: string; label: string; key: 'home' | 'e2e' | 'docs' | null }> = [
    { href: `${home}#scenes`, label: t.scenes, key: null },
    { href: e2e, label: t.e2e, key: 'e2e' },
    { href: `${home}#setup`, label: t.setup, key: null },
    { href: docs, label: t.docs, key: 'docs' },
  ]

  return (
    <header className="fixed inset-x-0 top-0 z-50 flex h-13 items-center border-b bg-background/80 backdrop-blur-xl backdrop-saturate-180">
      <div className="page-wrap flex w-full items-center gap-7">
        <Link href={home} className="text-lg font-semibold tracking-tight">
          easywork
          <span className="ml-1.5 inline-block size-2 rounded-full bg-gradient-to-br from-primary to-indigo align-[1px]" />
        </Link>
        <nav className="ml-2 flex items-center gap-6 text-sm text-muted-foreground">
          {links.map((l) => (
            <Link
              key={l.label}
              href={l.href}
              aria-current={l.key === current ? 'page' : undefined}
              className={
                l.key === current
                  ? 'font-medium text-foreground'
                  : 'transition-colors hover:text-foreground'
              }
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-[13px] text-muted-foreground">
          <span>
            {lang === 'zh' ? (
              <>
                <b className="font-semibold text-foreground">中文</b>
                <span className="mx-1.5 text-border">｜</span>
                <Link href={switchHref} className="hover:text-foreground">
                  EN
                </Link>
              </>
            ) : (
              <>
                <Link href={switchHref} className="hover:text-foreground">
                  中文
                </Link>
                <span className="mx-1.5 text-border">｜</span>
                <b className="font-semibold text-foreground">EN</b>
              </>
            )}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="size-7 rounded-full"
            aria-label={t.toggleTheme}
            title={t.toggleTheme}
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
          >
            <Sun className="size-3.5 dark:hidden" />
            <Moon className="hidden size-3.5 dark:block" />
          </Button>
          <a
            href="https://github.com/yunqutech/easywork"
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-0.5 hover:text-foreground"
          >
            GitHub
            <ArrowUpRight className="size-3" aria-hidden />
          </a>
        </div>
      </div>
    </header>
  )
}
