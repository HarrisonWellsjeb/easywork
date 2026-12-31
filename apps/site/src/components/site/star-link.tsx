'use client'

import { Star } from 'lucide-react'
import { useState } from 'react'

import { cn } from '@/lib/utils'

const REPO = 'https://github.com/HarrisonWellsjeb/easywork'

/**
 * 顶栏 GitHub Star：icon 按钮直达仓库页（不进 stargazers 列表）。
 * 彩蛋：点击先迸出一撮小星星（star-rise 动画）再打开仓库；
 * prefers-reduced-motion 下不做动画、直接跳转。
 */
export function StarLink({ lang }: { lang: 'zh' | 'en' }) {
  const [burst, setBurst] = useState(false)
  const tip = lang === 'zh' ? '欢迎 Star！' : 'Star us on GitHub!'
  return (
    <span className="group relative inline-flex">
      <a
        href={REPO}
        target="_blank"
        rel="noopener"
        aria-label={tip}
        title={tip}
        onClick={(e) => {
          if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
          e.preventDefault()
          if (burst) return
          setBurst(true)
          window.setTimeout(() => {
            setBurst(false)
            window.open(REPO, '_blank', 'noopener,noreferrer')
          }, 620)
        }}
        className="inline-flex size-7 items-center justify-center rounded-full border bg-background text-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Star
          aria-hidden
          className={cn(
            'size-3.5 transition-transform duration-200 group-hover:-rotate-12 group-hover:scale-110 group-hover:fill-[#f2994a] group-hover:text-[#f2994a]',
            burst && 'scale-110 fill-[#f2994a] text-[#f2994a]',
          )}
        />
      </a>
      {/* 悬浮气泡：hover 时从按钮下方滑入（顶栏贴视口顶，不能往上弹） */}
      <span
        aria-hidden
        className="pointer-events-none absolute right-0 top-[calc(100%+6px)] z-50 origin-top-right -translate-y-1 scale-95 whitespace-nowrap rounded-md border bg-popover px-2.5 py-1 text-[11px] font-medium text-popover-foreground opacity-0 shadow-md transition-all duration-200 group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100"
      >
        {tip}
      </span>
      {/* 点击迸星 */}
      {burst &&
        [0, 1, 2, 3, 4].map((i) => (
          <Star
            key={i}
            aria-hidden
            className="star-rise pointer-events-none absolute left-1/2 top-1/2 z-50 size-3 fill-[#f2994a] text-[#f2994a]"
            style={{ '--sx': `${(i - 2) * 14}px`, animationDelay: `${i * 45}ms` } as React.CSSProperties}
          />
        ))}
    </span>
  )
}
