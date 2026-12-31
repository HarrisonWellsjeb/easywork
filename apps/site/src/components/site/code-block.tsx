'use client'

import { useState } from 'react'

import { MacWindowBar } from '@/components/site/mac-window'
import { cn } from '@/lib/utils'

/** 终端窗：macOS 三点 + mono 命令块 + 复制按钮。 */
export function CodeBlock({
  title,
  code,
  copyLabel,
  copiedText,
}: {
  title: string
  code: string
  copyLabel: string
  copiedText: string
}) {
  const [copied, setCopied] = useState(false)

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
    } catch {
      /* 剪贴板不可用（非安全上下文）时静默 */
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="overflow-hidden rounded-[14px] border border-white/[0.04] bg-[#08090a] shadow-[3px_5px_30px_rgba(0,0,0,0.22),0_1px_3px_rgba(0,0,0,0.12)] dark:bg-[#131316]">
      <div className="relative">
        <MacWindowBar title={title} className="pr-14" />
        <button
          type="button"
          onClick={onCopy}
          className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer rounded-md border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[11px] text-[#b0b0b5] transition-colors hover:bg-white/[0.12] hover:text-white"
        >
          {copied ? copiedText : copyLabel}
        </button>
      </div>
      <pre
        className={cn(
          'overflow-x-auto px-4 py-3.5 font-mono text-[12.5px] leading-relaxed text-[#e8e8ea]',
        )}
      >
        {code.split('\n').map((line, i) => (
          <div key={i} className={line.startsWith('$') ? 'text-white' : 'text-[#a0a5ad]'}>
            {line || '\u00a0'}
          </div>
        ))}
      </pre>
    </div>
  )
}
