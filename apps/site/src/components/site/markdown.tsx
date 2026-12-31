import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { createHighlighter, type Highlighter } from 'shiki'

import { CodeLight } from '@/components/site/code-light'

/** skills 页实际用到的语言；未知语言按纯文本处理，highlighter 只加载这一小集。 */
const LANGS: Record<string, true> = {
  json: true,
  ts: true,
  bash: true,
  text: true,
  markdown: true,
}

/** 构建期共享 highlighter（RSC 单例）：github light/dark 双主题。 */
let highlighterPromise: Promise<Highlighter> | undefined
function getHighlighter(): Promise<Highlighter> {
  highlighterPromise ??= createHighlighter({
    themes: ['github-light', 'github-dark'],
    langs: Object.keys(LANGS),
  })
  return highlighterPromise
}

/** 代码块 → 双主题 HTML；defaultColor:false，颜色全部交给 CSS 变量在 .dark 下切换。 */
export async function highlightCode(code: string, lang: string): Promise<string> {
  const hl = await getHighlighter()
  return hl.codeToHtml(code, {
    lang,
    themes: { light: 'github-light', dark: 'github-dark' },
    defaultColor: false,
  })
}

/** react-markdown pre>code 的元素形状边界；仅读取 props.className 与 props.children。 */
type MdElement = React.ReactElement<{ className?: string; children?: React.ReactNode }>
function isMdElement(node: React.ReactNode): node is MdElement {
  return typeof node === 'object' && node !== null && 'props' in node
}

/** 递归取 React 子树的纯文本（react-markdown 的 pre>code 原文提取）。 */
function toText(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(toText).join('')
  if (!isMdElement(node)) return ''
  return toText(node.props.children)
}

/** pre 子级 code 元素 → { code 原文, fence 语言 }。 */
function codeInfo(children: React.ReactNode): { code: string; lang: string } {
  const el = Array.isArray(children) ? children[0] : children
  if (!isMdElement(el)) return { code: '', lang: 'text' }
  const raw = /language-([\w-]+)/.exec(el.props.className ?? '')?.[1] ?? 'text'
  return { code: toText(el.props.children).replace(/\n$/, ''), lang: raw }
}

/** SKILL.md markdown 样式：正文与现有文档排版同构；表格同 DataTable；行内代码同 C。 */
function mdComponents(en: boolean): Components {
  const copy = en
    ? { copyLabel: 'Copy', copiedText: 'Copied', failedText: 'Copy failed, select manually' }
    : { copyLabel: '复制', copiedText: '已复制', failedText: '复制失败，请手动选择' }
  return {
    h1: (p) => <h2 className="mt-7 mb-2 text-[16px] font-bold tracking-tight" {...p} />,
    h2: (p) => <h3 className="mt-5 mb-2 text-[14.5px] font-semibold" {...p} />,
    h3: (p) => <h4 className="mt-4 mb-1.5 text-[13.5px] font-semibold" {...p} />,
    h4: (p) => <h5 className="mt-4 mb-1.5 text-[13px] font-semibold" {...p} />,
    p: (p) => <p className="my-2 max-w-[720px] text-[13.5px] leading-[1.8] text-pretty" {...p} />,
    ul: (p) => (
      <ul
        className="my-2 max-w-[720px] list-disc space-y-2 pl-[18px] text-[13.5px] leading-[1.8]"
        {...p}
      />
    ),
    ol: (p) => (
      <ol
        className="my-2 max-w-[720px] list-decimal space-y-2 pl-[18px] text-[13.5px] leading-[1.8]"
        {...p}
      />
    ),
    li: (p) => <li className="marker:text-muted-foreground" {...p} />,
    strong: (p) => <b className="font-semibold text-foreground" {...p} />,
    a: (p) => <a target="_blank" rel="noopener" className="text-link hover:underline" {...p} />,
    blockquote: (p) => (
      <blockquote
        className="my-2 max-w-[720px] border-l-2 border-border pl-3 text-[13.5px] text-muted-foreground"
        {...p}
      />
    ),
    hr: () => <hr className="my-4 border-border" />,
    table: (p) => (
      <div className="my-3 overflow-x-auto rounded-xl border bg-card">
        <table className="w-full border-collapse text-[12.5px]" {...p} />
      </div>
    ),
    thead: (p) => <thead className="border-b" {...p} />,
    th: (p) => (
      <th
        scope="col"
        className="px-3.5 py-2.5 text-left text-xs font-medium text-muted-foreground"
        {...p}
      />
    ),
    td: (p) => (
      <td
        className="border-b px-3.5 py-2.5 align-top text-[12.5px] leading-relaxed last:border-b-0"
        {...p}
      />
    ),
    tr: (p) => <tr className="border-b last:border-b-0" {...p} />,
    code: (p) => (
      <code className="rounded-md bg-muted px-1.5 py-px font-mono text-[0.86em]" {...p} />
    ),
    pre: async ({ children }) => {
      const { code, lang } = codeInfo(children)
      const html = await highlightCode(code, LANGS[lang] ? lang : 'text')
      return <CodeLight code={code} html={html} {...copy} />
    },
  }
}

/**
 * SKILL.md / TOOL_CONTRACT.md 渲染器（RSC，零客户端 JS）：
 * react-markdown + remark-gfm 解析，代码块构建期 shiki 高亮。
 */
export function Markdown({ doc, en }: { doc: string; en?: boolean }) {
  return (
    <div className="mk">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents(en === true)}>
        {doc}
      </ReactMarkdown>
    </div>
  )
}
