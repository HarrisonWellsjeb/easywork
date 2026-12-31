'use client'

/* /docs 已分章迁移至 /mcp：按旧 hash 锚点映射章节后跳转（全部 H2 id 在章节页中原样保留）。 */
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

const CHAPTER: Record<string, string> = {
  intro: 'overview',
  install: 'install',
  broker: 'broker',
  hosts: 'hosts',
  login: 'login',
  tools: 'tools',
  'tool-details': 'tools',
  scenes: 'scenes',
  e2e: 'e2e',
  env: 'reference',
  faq: 'reference',
}

export default function DocsRedirect() {
  const router = useRouter()
  useEffect(() => {
    const hash = location.hash.slice(1)
    const chapter = CHAPTER[hash] ?? 'overview'
    router.replace(`/mcp/${chapter}${hash ? `#${hash}` : ''}`)
  }, [router])
  return (
    <p className="page-wrap pt-24 text-sm text-muted-foreground">
      文档已迁移至{' '}
      <a href="/mcp" className="text-link">
        /mcp
      </a>
      ，正在跳转…
    </p>
  )
}
