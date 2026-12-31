'use client'

/* /en/docs moved to /en/mcp chapter pages; keep legacy hash anchors. */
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

export default function EnDocsRedirect() {
  const router = useRouter()
  useEffect(() => {
    const hash = location.hash.slice(1)
    const chapter = CHAPTER[hash] ?? 'overview'
    router.replace(`/en/mcp/${chapter}${hash ? `#${hash}` : ''}`)
  }, [router])
  return (
    <p className="page-wrap pt-24 text-sm text-muted-foreground">
      Docs moved to{' '}
      <a href="/en/mcp" className="text-link">
        /en/mcp
      </a>
      , redirecting…
    </p>
  )
}
