'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

/** 章节间站内导航时把 MCP 文档滚动容器归零（首挂载/纯 hash 变化不动，保住锚点定位）。 */
export function ScrollTopOnNavigate() {
  const pathname = usePathname()
  const prev = useRef<string | null>(null)
  useEffect(() => {
    if (prev.current !== null && prev.current !== pathname) {
      document.getElementById('mcp-scroll')?.scrollTo({ top: 0 })
    }
    prev.current = pathname
  }, [pathname])
  return null
}
