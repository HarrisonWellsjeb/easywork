'use client'

import { useRef, useState } from 'react'

import { cn } from '@/lib/utils'

/** 文档页浅色代码块（非终端窗）：复制按钮 + mono 正文。 */
export function CodeLight({
  code,
  html,
  copyLabel = '复制',
  copiedText = '已复制',
  failedText = '复制失败，请手动选择',
}: {
  code: string
  /** 构建期高亮 HTML（shiki）；提供时替代纯文本行渲染，复制按钮仍用 code 原文。 */
  html?: string
  copyLabel?: string
  copiedText?: string
  failedText?: string
}) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle')
  const timer = useRef<number | undefined>(undefined)
  return (
    <div className="group relative my-3 overflow-hidden rounded-lg border bg-muted">
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code)
            setState('done')
          } catch {
            setState('failed')
          }
          clearTimeout(timer.current)
          timer.current = window.setTimeout(() => setState('idle'), 1800)
        }}
        className={cn(
          'absolute right-2.5 top-2.5 inline-flex cursor-pointer items-center gap-1 rounded-md border bg-background px-2 py-0.5 text-[11px] transition-opacity',
          'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          state === 'done'
            ? 'text-success'
            : state === 'failed'
              ? 'text-danger'
              : 'text-muted-foreground hover:text-foreground',
        )}
      >
        {state === 'done' && (
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-3"
          >
            <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
          </svg>
        )}
        {state === 'done' ? copiedText : state === 'failed' ? failedText : copyLabel}
      </button>
      <span aria-live="polite" className="sr-only">
        {state === 'done' ? copiedText : state === 'failed' ? failedText : ''}
      </span>
      {html ? (
        <div
          className="overflow-x-auto px-4 py-3 font-mono text-[12.5px] leading-relaxed"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <pre className="overflow-x-auto px-4 py-3 font-mono text-[12.5px] leading-relaxed text-foreground">
          {code.split('\n').map((line, i) => (
            <div key={i}>{line || '\u00a0'}</div>
          ))}
        </pre>
      )}
    </div>
  )
}
