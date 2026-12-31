'use client'

import { useEffect, useState } from 'react'

import { cn } from '@/lib/utils'

/** 文档左侧目录：IntersectionObserver 高亮当前节（标题进入视口上缘即切换）。 */
export function DocsToc({ items, label }: { items: Array<[string, string]>; label: string }) {
  const [active, setActive] = useState(items[0]?.[0] ?? '')

  useEffect(() => {
    const heads = items
      .map(([id]) => document.getElementById(id))
      .filter((el): el is HTMLElement => !!el)
    if (!heads.length) return
    const obs = new IntersectionObserver(
      (entries) => {
        // 取视口上缘之上最后一个标题；都在下方时取第一个
        let cur = heads[0].id
        for (const h of heads) {
          if (h.getBoundingClientRect().top <= 96) cur = h.id
        }
        if (entries.some((e) => e.isIntersecting)) setActive(cur)
      },
      { rootMargin: '-80px 0px -70% 0px', threshold: 0 },
    )
    heads.forEach((h) => obs.observe(h))
    return () => obs.disconnect()
  }, [items])

  return (
    <nav aria-label={label} className="sticky top-[76px] grid gap-px self-start max-md:static">
      {items.map(([id, text]) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={active === id ? 'true' : undefined}
          className={cn(
            'rounded-md px-2.5 py-1 text-[13px] transition-colors',
            active === id
              ? 'bg-muted font-medium text-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          {text}
        </a>
      ))}
    </nav>
  )
}
