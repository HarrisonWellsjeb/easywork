'use client'

import { useState } from 'react'

import { cn } from '@/lib/utils'

/**
 * 文件视图（源文件 / 预览切换，默认源文件）：面包屑 + 右侧分段控件。
 * 两个视图的内容都是服务端构建期渲染好的 React 节点，客户端只切可见性。
 */
export function FileView({
  breadcrumb,
  preview,
  raw,
  labels,
}: {
  breadcrumb: React.ReactNode
  preview: React.ReactNode
  raw: React.ReactNode
  /** [源文件标签, 预览标签]；源文件为缺省视图。 */
  labels: [string, string]
}) {
  const [mode, setMode] = useState<'raw' | 'preview'>('raw')
  return (
    <>
      <div className="flex items-center justify-between gap-3 border-b px-4 py-2">
        {breadcrumb}
        <div role="tablist" className="flex shrink-0 gap-0.5 rounded-md bg-muted p-0.5">
          {(['raw', 'preview'] as const).map((m, i) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn(
                'cursor-pointer rounded-[5px] px-2 py-0.5 text-[11.5px] transition-colors',
                mode === m
                  ? 'bg-background font-medium text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {labels[i]}
            </button>
          ))}
        </div>
      </div>
      <div hidden={mode !== 'preview'} className="px-5 py-4">
        {preview}
      </div>
      <div hidden={mode !== 'raw'} className="px-4 py-3">
        {raw}
      </div>
    </>
  )
}
