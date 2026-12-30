'use client'

import { useState } from 'react'

import { cn } from '@/lib/utils'

/** 文档页浅色代码块（非终端窗）：复制按钮 + mono 正文。 */
export function CodeLight({
  code,
  copyLabel = '复制',
  copiedText = '已复制 ✓',
}: {
  code: string
  copyLabel?: string
  copiedText?: string
}) {
  const [done, setDone] = useState(false)
  return (
    <div className="group relative my-3 overflow-hidden rounded-lg border bg-muted/60">
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code)
          } catch {
            /* ignore */
          }
          setDone(true)
          setTimeout(() => setDone(false), 1500)
        }}
        className="absolute right-2.5 top-2.5 rounded-md border bg-background px-2 py-0.5 text-[11px] text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100"
      >
        {done ? copiedText : copyLabel}
      </button>
      <pre className="overflow-x-auto px-4 py-3 font-mono text-[12.5px] leading-relaxed text-foreground">
        {code.split('\n').map((line, i) => (
          <div key={i}>{line || '\u00a0'}</div>
        ))}
      </pre>
    </div>
  )
}
