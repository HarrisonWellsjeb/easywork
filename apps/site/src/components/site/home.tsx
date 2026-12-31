'use client'

import Link from 'next/link'
import { useState } from 'react'

import { CodeBlock } from '@/components/site/code-block'
import { MacWindow } from '@/components/site/mac-window'
import { homeDict } from '@/lib/home-dict'
import type { Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/** 节容器：88px 节奏 + 地面切换（bg / bg-alt），标题居中。 */
function Section({ id, alt, children }: { id: string; alt?: boolean; children: React.ReactNode }) {
  return (
    <section id={id} className={cn('py-[88px]', alt && 'bg-muted')}>
      <div className="mx-auto max-w-5xl px-6">{children}</div>
    </section>
  )
}

function SecHead({ h2, p }: { h2: string; p: string }) {
  return (
    <div className="mx-auto mb-14 max-w-2xl text-center">
      <h2 className="mb-3.5 text-[clamp(28px,3.4vw,42px)] font-bold leading-[1.12] tracking-tight">
        {h2}
      </h2>
      <p className="m-0 text-[17px] leading-relaxed text-muted-foreground">{p}</p>
    </div>
  )
}

function Caption({ children }: { children: React.ReactNode }) {
  return <p className="mt-5 text-center text-[13px] text-subtle-foreground">{children}</p>
}

function Mono({ children }: { children: React.ReactNode }) {
  return <span className="font-mono text-[12px]">{children}</span>
}

/** 行内 code chip（浅灰底，主题自适应）。 */
function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded-md border bg-muted px-1.5 py-px font-mono text-[11.5px] text-foreground">
      {children}
    </code>
  )
}

export function Home({ lang }: { lang: Lang }) {
  const d = homeDict[lang]
  const home = lang === 'zh' ? '/' : '/en/'

  return (
    <>
      {/* hero */}
      <section className="px-6 pb-6 pt-[168px] text-center">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-[clamp(40px,5.6vw,68px)] font-bold leading-[1.08] tracking-[-0.025em]">
            {d.hero.h1[0]}
            <em className="not-italic text-link">{d.hero.h1[1]}</em>
          </h1>
          <p className="mx-auto mt-5 max-w-[640px] text-[17px] leading-relaxed text-muted-foreground">
            {d.hero.sub}
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="#setup"
              className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
            >
              {d.hero.cta}
            </Link>
            <span className="inline-flex items-center gap-2 rounded-lg border bg-card py-1.5 pl-3 pr-1.5 font-mono text-[12.5px]">
              <span>
                <span className="text-success">$</span> {d.hero.cmd}
              </span>
              <CopyCmdButton text={d.hero.cmd} label={d.hero.copyLabel} copied={d.hero.copied} />
            </span>
          </div>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-2.5 text-[13px] text-muted-foreground">
            {d.hero.platforms.map((p) => (
              <span key={p} className="rounded-full border bg-card px-3 py-1">
                <b className="font-semibold text-foreground">{p}</b>
              </span>
            ))}
            <span className="rounded-full border bg-card px-3 py-1">
              {d.hero.hostsNote}
              <b className="font-semibold text-foreground">{d.hero.hosts}</b>
            </span>
          </div>
        </div>
      </section>

      {/* proof：真实任务 issue 视图 */}
      <Section id="proof">
        <SecHead h2={d.proof.h2} p={d.proof.p} />
        <MacWindow title={d.proof.windowTitle} className="mx-auto max-w-[900px]">
          <div className="grid grid-cols-1fr-[264px] max-md:grid-cols-1">
            <div className="border-r border-white/[0.07] px-6 py-6 max-md:border-r-0">
              <div className="inline-flex items-center gap-2 font-mono text-xs text-muted-foreground">
                <span className="text-[#e8e8ea]">{d.proof.issueId}</span>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-success/12 px-2 py-0.5 text-[11.5px] text-success">
                  <i className="inline-block size-[7px] rounded-full bg-success" />
                  {d.proof.statusPill}
                </span>
              </div>
              <div className="mb-4 mt-2.5 text-[19px] font-semibold tracking-tight text-[#e8e8ea]">
                {d.proof.issueTitle}
              </div>
              <div className="flex flex-col gap-4">
                {d.proof.timeline.map((item, i) => (
                  <div key={i} className="flex gap-3">
                    <span className="relative flex flex-none after:absolute after:left-1/2 after:top-full after:h-4 after:w-px after:-translate-x-1/2 after:bg-white/10 last:after:hidden">
                      <span
                        className={cn(
                          'mt-0.5 size-[9px] rounded-full border',
                          item.sys
                            ? 'border-transparent bg-transparent border-[#8a8f98]'
                            : item.ok
                              ? 'border-success bg-success'
                              : 'border-primary bg-primary',
                        )}
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2.5 font-mono text-[11px] text-[#8a8f98]">
                        <span className="font-semibold text-[#e8e8ea]">{item.who}</span>
                        <span>{item.when}</span>
                        {item.phase ? <span>{item.phase}</span> : null}
                      </div>
                      {item.sysline ? (
                        <div className="mt-1 text-[12.5px] text-[#8a8f98]">{item.sysline}</div>
                      ) : (
                        <div className="mt-1 text-[13px] leading-[1.65] text-[#c9ccd1]">
                          {renderWithCodes(item.body, item.codes ?? [])}
                          {item.table ? (
                            <div className="mt-2.5 overflow-hidden rounded-lg border border-white/[0.07]">
                              <table className="w-full border-collapse text-xs">
                                <thead>
                                  <tr className="bg-white/[0.03]">
                                    {item.table.head.map((h) => (
                                      <th
                                        key={h}
                                        className="px-3 py-1.5 text-left font-medium text-[#8a8f98]"
                                      >
                                        {h}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {item.table.rows.map((row) => (
                                    <tr
                                      key={row[0]}
                                      className="border-t border-white/[0.06] text-[#c9ccd1]"
                                    >
                                      <td className="px-3 py-1.5">{row[0]}</td>
                                      <td className="px-3 py-1.5 font-mono tabular-nums">
                                        {row[1]}
                                      </td>
                                      <td className="px-3 py-1.5 font-mono tabular-nums text-success">
                                        {row[2]}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : null}
                          {item.after ? <div className="mt-2">{item.after}</div> : null}
                          {item.attach ? (
                            <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-white/[0.09] bg-white/[0.04] px-2 py-1 font-mono text-[11px] text-[#a0a5ad]">
                              <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
                                <path
                                  d="M2.5 1.5h5l2 2v7h-7z"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.1"
                                  strokeLinejoin="round"
                                />
                                <path
                                  d="M7.5 1.5v2h2"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.1"
                                  strokeLinejoin="round"
                                />
                              </svg>
                              {item.attach}
                            </span>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="px-5 py-6">
              {d.proof.fields.map(([k, v]) => (
                <div
                  key={k}
                  className="flex items-center justify-between border-b border-white/[0.06] py-2.5 text-xs last:border-b-0"
                >
                  <span className="text-[#8a8f98]">{k}</span>
                  <b className="font-medium text-[#e8e8ea]">{v}</b>
                </div>
              ))}
            </div>
          </div>
        </MacWindow>
        <Caption>{renderCaption(d.proof.caption, [d.proof.issueId])}</Caption>
      </Section>

      {/* 三步接入 */}
      <Section id="setup" alt>
        <SecHead h2={d.setup.h2} p={d.setup.p} />
        <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-1">
          {d.setup.steps.map((s) => (
            <div key={s.h3} className="flex flex-col gap-2.5">
              <h3 className="m-0 text-[15px] font-semibold">{s.h3}</h3>
              <p className="m-0 text-[13px] text-muted-foreground">{s.p}</p>
              <div className="mt-1">
                <CodeBlock
                  title={s.title}
                  code={s.code}
                  copyLabel={d.copyLabel}
                  copiedText={d.copied}
                />
              </div>
              <p className="m-0 mt-2 text-[12.5px]">
                <Link href={s.moreHref} className="text-link hover:underline">
                  {s.more}
                </Link>
              </p>
            </div>
          ))}
        </div>
      </Section>

      {/* 管理语言：board + 工具库 */}
      <Section id="scenes">
        <SecHead h2={d.scenes.h2} p={d.scenes.p} />
        <div className="grid grid-cols-[1.15fr_1fr] items-start gap-5 max-lg:grid-cols-1">
          {/* 看板 */}
          <div className="grid grid-cols-3 gap-3 rounded-xl border bg-card p-4 shadow-sm max-md:grid-cols-1">
            {d.scenes.board.map((col) => (
              <div key={col.head} className="min-w-0">
                <div className="mb-2.5 flex items-center gap-[3px] text-[11px] font-medium text-muted-foreground">
                  <span className="size-2 rounded-full" style={{ background: col.dot }} />
                  {col.head}
                </div>
                <div className="flex flex-col gap-2">
                  {col.cards.map((card) => (
                    <div
                      key={card.id}
                      className="rounded-lg border bg-background p-2.5 transition-colors hover:border-foreground/20"
                    >
                      <div className="text-xs leading-snug text-foreground">{card.t}</div>
                      <div className="mt-1.5 flex items-center gap-1.5 font-mono text-[10.5px] text-muted-foreground">
                        <span>{card.id}</span>
                        <span
                          className={cn(
                            'rounded border px-1 py-px font-sans text-[10px]',
                            card.tagOk
                              ? 'border-success/40 text-success'
                              : 'border-border text-muted-foreground',
                          )}
                        >
                          {card.tag}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {/* 工具库表 */}
          <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="flex items-baseline justify-between border-b px-4 py-3">
              <span className="text-[13px] font-semibold">{d.scenes.db.name}</span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {d.scenes.db.count}
              </span>
            </div>
            <Table rows={d.scenes.db.rows} head={d.scenes.db.head} />
          </div>
        </div>
        <Caption>
          {d.scenes.caption}{' '}
          <Link href={d.scenes.toolsHref} className="text-link hover:underline">
            {d.scenes.toolsLabel}
          </Link>
        </Caption>
      </Section>

      {/* 场景编排终端 */}
      <Section id="orchestration" alt>
        <SecHead h2={d.orchestration.h2} p={d.orchestration.p} />
        <MacWindow title={d.orchestration.windowTitle} className="mx-auto max-w-[880px]">
          <div className="px-4.5 py-4 font-mono text-[12.5px] leading-[1.9] text-[#e8e8ea]">
            <div className="mb-2.5 border-b border-white/[0.09] pb-2.5 text-[13.5px]">
              <span className="mr-2 text-success">❯</span>
              {d.orchestration.user}
            </div>
            {d.orchestration.lines.map((line, i) => (
              <div key={i} className="text-[#c9ccd1]">
                {line.parts.map((part, j) =>
                  part.tool ? (
                    <span
                      key={j}
                      className="mr-0.5 rounded bg-indigo/20 px-1.5 py-px text-[#e8e8ea] dark:bg-indigo/25"
                    >
                      {part.tool}
                    </span>
                  ) : part.ok ? (
                    <span key={j} className="text-success">
                      {part.ok}
                    </span>
                  ) : (
                    <span key={j}>{part.text}</span>
                  ),
                )}
              </div>
            ))}
            <div className="mt-2 text-[#8a8f98]">{d.orchestration.sys}</div>
            <div className="mt-2 text-success">{d.orchestration.done}</div>
          </div>
        </MacWindow>
        <Caption>
          {d.orchestration.captionPre}
          <Link href={d.orchestration.scenesHref} className="text-link hover:underline">
            {d.orchestration.scenesLabel}
          </Link>
          {d.orchestration.captionPost}
        </Caption>
      </Section>

      {/* closing */}
      <section className="px-6 py-[88px] text-center">
        <h2 className="m-0 text-[clamp(28px,4vw,44px)] font-bold tracking-[-0.02em]">
          {d.closing.h2}
        </h2>
        <p className="mt-3 text-[17px] text-muted-foreground">{d.closing.p}</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <span className="inline-flex items-center gap-2 rounded-lg border bg-card py-1.5 pl-3 pr-1.5 font-mono text-[12.5px]">
            <span>
              <span className="text-success">$</span> {d.hero.cmd}
            </span>
            <CopyCmdButton text={d.hero.cmd} label={d.hero.copyLabel} copied={d.hero.copied} />
          </span>
          <Link
            href={d.closing.docsHref}
            className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
          >
            {d.closing.docsCta}
          </Link>
        </div>
      </section>
    </>
  )
}

function Table({
  rows,
  head,
}: {
  rows: {
    dom: string
    dot: string
    tools: string[]
    desc: string
    href?: string
    hrefLabel?: string
  }[]
  head: [string, string, string]
}) {
  return (
    <table className="w-full border-collapse text-[13px]">
      <thead>
        <tr className="border-b">
          {head.map((h) => (
            <th key={h} className="px-4 py-2 text-left text-xs font-medium text-muted-foreground">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.dom} className="border-b last:border-b-0">
            <td className="px-4 py-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                <i className="size-2 rounded-sm" style={{ background: r.dot }} />
                {r.dom}
              </span>
            </td>
            <td className="px-4 py-2.5">
              <span className="flex flex-wrap gap-1">
                {r.tools.map((tool) => (
                  <code key={tool} className="rounded bg-muted px-1.5 py-px font-mono text-[11px]">
                    {tool}
                  </code>
                ))}
              </span>
            </td>
            <td className="px-4 py-2.5 text-xs leading-relaxed text-muted-foreground">
              {r.desc}
              {r.href ? (
                <>
                  {' '}
                  <Link href={r.href} className="text-link hover:underline">
                    {r.hrefLabel}
                  </Link>
                </>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function CopyCmdButton({ text, label, copied }: { text: string; label: string; copied: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
        } catch {
          /* ignore */
        }
        setDone(true)
        setTimeout(() => setDone(false), 1500)
      }}
      className="cursor-pointer rounded-md border bg-muted px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
    >
      {done ? copied : label}
    </button>
  )
}

/** 正文中的 `codes` 高亮：正则由 codes 集合转义生成，split 后逐段命中即包 code chip。 */
function renderWithCodes(body: string, codes: string[]) {
  if (!codes.length) return [body]
  const re = new RegExp(
    `(${codes.map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`,
    'g',
  )
  return body
    .split(re)
    .map((p, i) => (codes.includes(p) ? <Code key={i}>{p}</Code> : <span key={i}>{p}</span>))
}

function renderCaption(text: string, codes: string[]) {
  return renderWithCodes(text, codes)
}
