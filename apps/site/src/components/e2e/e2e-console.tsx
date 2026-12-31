'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronRight, ExternalLink, GitCommitHorizontal, Package, Search } from 'lucide-react'

import {
  CONSOLE_BASE,
  STATUS_COLOR,
  e2eT,
  fmtRel,
  fmtTime,
  hostOf,
  type CaseRow,
  type CaseRunRow,
  type E2eDict,
  type E2eStats,
  type Lang,
} from '@/lib/i18n'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { ImageIcon } from 'lucide-react'
import { MotionConfig, motion } from 'motion/react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

type ConnState = 'init' | 'ok' | 'down'

/** 上报人：头像 + 名称（缺失降级首字符圆底）。 */
function UploaderCell({ uploader }: { uploader: CaseRow['uploader'] }) {
  if (!uploader || (!uploader.nick && !uploader.unionId))
    return <span className="text-muted-foreground">—</span>
  const name = uploader.nick || uploader.unionId
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Avatar className="size-[18px]">
        {uploader.avatarUrl ? (
          <AvatarImage src={uploader.avatarUrl} alt="" referrerPolicy="no-referrer" />
        ) : null}
        <AvatarFallback>{Array.from(name)[0] ?? '?'}</AvatarFallback>
      </Avatar>
      <span>{name}</span>
    </span>
  )
}

function StatusDot({ status, t }: { status: string; t: E2eDict }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`inline-block size-2 rounded-full ${STATUS_COLOR[status] ?? 'bg-subtle-foreground'}`}
      />
      {t.status[status] ?? status}
    </span>
  )
}

/** 状态计数彩点（run 行：通过/失败/环境/跳过）。 */
function StatusDots({ r, t }: { r: E2eStats['recentRuns'][number]; t: E2eDict }) {
  return (
    <span className="inline-flex items-center gap-2 font-mono text-xs tabular-nums">
      {(['passed', 'failed', 'broken', 'skipped'] as const).map((k) => (
        <span key={k} className="inline-flex items-center gap-1" title={`${t.status[k]} ${r[k]}`}>
          <span className={`inline-block size-2 rounded-full ${STATUS_COLOR[k]}`} />
          {r[k]}
        </span>
      ))}
    </span>
  )
}

/** 环境整包（schema env.package）。 */
interface RunPackage {
  name?: string
  version?: string
  buildTime?: string
  jobUrl?: string
  packageUrl?: Record<string, unknown>
  verify?: {
    intact?: boolean
    items?: Array<{
      component?: string
      expected?: string
      actual?: string
      match?: boolean
      note?: string
    }>
  }
}

/** 版本列：有整包时显示包版本 + 构建跳转（整包是产品运行的版本身份）；否则退回分支 + commit 图标。 */
function VersionCell({
  branch,
  commit,
  commitUrl,
  packageVersion,
  packageJobUrl,
  t,
}: {
  branch: string
  commit: string
  commitUrl?: string
  packageVersion?: string
  packageJobUrl?: string
  t: E2eDict
}) {
  if (packageVersion) {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs whitespace-nowrap">
        <span className="text-foreground">{packageVersion}</span>
        {packageJobUrl ? (
          <a
            href={packageJobUrl}
            target="_blank"
            rel="noreferrer"
            title={t.viewBuild}
            aria-label={t.viewBuild}
            className="inline-flex items-center text-subtle-foreground transition-colors hover:text-foreground"
          >
            <Package className="size-3.5" />
          </a>
        ) : null}
      </span>
    )
  }
  if (!branch && !commit) return <span className="text-muted-foreground">—</span>
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs whitespace-nowrap">
      {branch ? (
        <span className="text-foreground">
          {branch.length > 24 ? `${branch.slice(0, 24)}…` : branch}
        </span>
      ) : null}
      {commit && commitUrl ? (
        <a
          href={commitUrl}
          target="_blank"
          rel="noreferrer"
          title={`${t.viewCommit} ${commit.slice(0, 7)}`}
          aria-label={`${t.viewCommit} ${commit.slice(0, 7)}`}
          className="inline-flex items-center text-subtle-foreground transition-colors hover:text-foreground"
        >
          <GitCommitHorizontal className="size-3.5" />
        </a>
      ) : null}
    </span>
  )
}

/** TB 用例跳转：深链直达 TB 内该用例 Modal（testcaseUrl），退计划页；均无则纯文本。 */
function CaseLink({
  id,
  title,
  url,
  t,
}: {
  id: string
  /** 有标题时双行（主用例表/flaky 表），否则单行 mono（run 明细） */
  title?: string
  url?: string
  t: E2eDict
}) {
  const body = (
    <>
      <div
        className={`font-mono ${title !== undefined ? 'text-[11px] text-subtle-foreground' : 'text-xs'}`}
      >
        {id}
      </div>
      {title !== undefined ? <div className="text-[13px]">{title || '—'}</div> : null}
    </>
  )
  if (!url) return <div className="leading-snug">{body}</div>
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      title={t.viewCase}
      onClick={(e) => e.stopPropagation()}
      className="block rounded-sm leading-snug text-foreground transition-colors hover:underline underline-offset-2"
    >
      {body}
    </a>
  )
}

/** 测试计划列：名称本身即链接（testplan.url），无链接退纯文本。 */
function PlanCell({ name, id, url, t }: { name: string; id?: string; url?: string; t: E2eDict }) {
  if (!name && !id) return <Badge variant="secondary">{t.planAdhoc}</Badge>
  const text = name || id?.slice(0, 8)
  if (!url)
    return <span className="whitespace-nowrap text-[12.5px] text-muted-foreground">{text}</span>
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      title={text}
      className="whitespace-nowrap text-[12.5px] text-muted-foreground transition-colors hover:text-foreground hover:underline underline-offset-2"
    >
      {text}
    </a>
  )
}

/** 整包与环境核对面板：intact 徽标 + 逐组件比对表 + 构建链接与整包下载。 */
function PackageVerifyPanel({ pkg, t }: { pkg: RunPackage; t: E2eDict }) {
  const intact = pkg.verify?.intact
  const downloads = Object.entries(pkg.packageUrl ?? {}).flatMap(([k, v]) =>
    typeof v === 'string'
      ? [[k, v] as const]
      : typeof v === 'object' && v !== null
        ? Object.entries(v as Record<string, string>).map(([a, u]) => [`${k}/${a}`, u] as const)
        : [],
  )
  return (
    <div className="mt-4 rounded-lg border border-border/60 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="text-[12.5px] font-medium text-foreground">{t.pkgTitle}</span>
        {intact !== undefined ? (
          <span
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] ${intact ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'}`}
          >
            <span
              className={`inline-block size-2 rounded-full ${intact ? 'bg-success' : 'bg-danger'}`}
            />
            {intact ? t.pkgIntact : t.pkgTampered}
          </span>
        ) : null}
        <span className="font-mono text-xs text-muted-foreground">
          {[pkg.name, pkg.version].filter(Boolean).join(' ')}
        </span>
        {pkg.buildTime ? (
          <span className="font-mono text-xs text-subtle-foreground">{pkg.buildTime}</span>
        ) : null}
        {pkg.jobUrl ? (
          <a
            href={pkg.jobUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[12px] text-muted-foreground transition-colors hover:text-foreground"
          >
            {t.viewBuild}
            <ExternalLink className="size-3" />
          </a>
        ) : null}
      </div>
      {pkg.verify?.items?.length ? (
        <Table className="mt-2">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {t.thPkg.map((h) => (
                <TableHead key={h} className="px-2.5 py-1.5 text-[11px]">
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pkg.verify.items.map((it) => (
              <TableRow key={it.component}>
                <TableCell className="px-2.5 py-1.5 text-[12.5px]">{it.component || '—'}</TableCell>
                <TableCell className="px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground">
                  {it.expected || '—'}
                </TableCell>
                <TableCell className="px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground">
                  {it.actual || '—'}
                </TableCell>
                <TableCell className="px-2.5 py-1.5 text-[12.5px]">
                  {it.match ? (
                    <span className="text-success">✓</span>
                  ) : (
                    <span className="text-danger" title={it.note}>
                      ✗{it.note ? ` ${it.note}` : ''}
                    </span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
      {downloads.length ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-[11.5px] text-subtle-foreground">{t.pkgDownload}</span>
          {downloads.map(([label, url]) => (
            <a
              key={label}
              href={url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[11.5px] text-muted-foreground transition-colors hover:text-foreground"
            >
              {label}
              <ExternalLink className="size-3" />
            </a>
          ))}
        </div>
      ) : null}
    </div>
  )
}

/** run 详情（console /api/e2e/runs/:id）：report.results 为 schema v1 用例明细（classification/defect 为对象）。 */
interface RunCaseResult {
  caseId: string
  title?: string
  status: string
  durationMs?: number
  attempts?: number
  failure?: {
    classification?: { category?: string } | string
    defect?: { shortId?: string; url?: string } | string
  }
  /** 服务端注入的用例深链（打开 TB 内该用例 Modal），空 = 无计划上下文 */
  testcaseUrl?: string
  /** schema v1：用例级证据（name/path/type/annotations）；path 为 run 内相对路径（attachments/...） */
  attachments?: Array<{
    name?: string
    path: string
    type?: string
    annotations?: EvidenceAnnotation[]
  }>
  /** schema v1：步骤级证据相对路径 */
  steps?: Array<{ evidence?: string[] }>
}

/** run 详情响应的附件账目（console attachments 表） */
interface RunAttachment {
  path: string
  contentType?: string
  size?: number
}

/** 截图圈选标注（REPORT_SCHEMA「截图标注」）：坐标相对图片宽高归一化 0~1 */
interface EvidenceAnnotation {
  x: number
  y: number
  w: number
  h: number
  label?: string
  color?: string
}

type EvidenceItem = {
  path: string
  name?: string
  type?: string
  annotations?: EvidenceAnnotation[]
}

/** 归一化 0~1 → 百分比（两位小数，避浮点尾数） */
const annPct = (v: number): number => Math.round(v * 10000) / 100

const ANN_COLOR = '#e5484d'

/** 圈选标注覆盖层：父容器需 relative 且与图片同框，百分比定位随图缩放不失配 */
function AnnotationOverlay({ annotations }: { annotations?: EvidenceAnnotation[] }) {
  if (!annotations?.length) return null
  return (
    <>
      {annotations.map((a, i) => (
        <span
          key={i}
          className="pointer-events-none absolute rounded-[4px] border-2"
          style={{
            left: `${annPct(a.x)}%`,
            top: `${annPct(a.y)}%`,
            width: `${annPct(a.w)}%`,
            height: `${annPct(a.h)}%`,
            borderColor: a.color ?? ANN_COLOR,
          }}
        >
          {a.label && (
            <span
              className="absolute left-0 top-0 max-w-full truncate rounded-br-[3px] rounded-tl-[2px] px-1 text-[10px] font-medium leading-[1.5] text-white"
              style={{ backgroundColor: a.color ?? ANN_COLOR }}
            >
              {a.label}
            </span>
          )}
        </span>
      ))}
    </>
  )
}

/** 汇总一个用例结果的证据路径（用例级 attachments 去重 + 步骤级 evidence，按 path 挂圈选标注） */
function evidenceOf(c: RunCaseResult): EvidenceItem[] {
  const out: EvidenceItem[] = []
  const seen = new Set<string>()
  const annByPath = new Map<string, EvidenceAnnotation[]>()
  for (const a of c.attachments ?? []) {
    if (!a.path) continue
    if (a.annotations?.length) annByPath.set(a.path, a.annotations)
    if (seen.has(a.path)) continue
    seen.add(a.path)
    out.push(a)
  }
  for (const s of c.steps ?? []) {
    for (const p of s.evidence ?? []) {
      if (!p || seen.has(p)) continue
      seen.add(p)
      out.push({ path: p, annotations: annByPath.get(p) })
    }
  }
  return out
}

/** 证据文件 URL：同源 /console 代理 → console /files/:runId/<path> */
const fileUrl = (runId: string, path: string): string =>
  `${CONSOLE_BASE}/files/${encodeURIComponent(runId)}/${path.split('/').map(encodeURIComponent).join('/')}`

const IMAGE_RE = /\.(png|jpe?g|webp|gif|bmp|svg)$/i

const isImageItem = (it: EvidenceItem): boolean =>
  Boolean(it.type && it.type.startsWith('image/')) || (!it.type && IMAGE_RE.test(it.path))

/** 证据触发芯片：只显数量，画廊收进右侧 Sheet（避免表格被证据墙撑爆） */
function EvidenceChip({ count, onClick }: { count: number; onClick: () => void }) {
  if (count === 0) return <span className="text-muted-foreground">—</span>
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      <ImageIcon className="size-3" />
      {count}
    </button>
  )
}

/** 页内 lightbox：大图预览 + 左右切换；不导航（杜绝浏览器因 octet-stream 触发下载） */
function Lightbox({
  runId,
  items,
  index,
  onIndex,
  onClose,
  t,
}: {
  runId: string
  items: EvidenceItem[]
  index: number
  onIndex: (i: number) => void
  onClose: () => void
  t: E2eDict
}) {
  useEffect(() => {
    // window 捕获阶段拦截：lightbox 打开时 ESC 只关 lightbox，不透传给 Sheet（Radix 在 document 监听）
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onClose()
        return
      }
      if (e.key === 'ArrowLeft') onIndex((index - 1 + items.length) % items.length)
      if (e.key === 'ArrowRight') onIndex((index + 1) % items.length)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [index, items.length, onClose, onIndex])
  const it = items[index]
  if (!it) return null
  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-3 bg-black/85 p-6"
      onClick={onClose}
    >
      <div
        className="relative inline-flex max-h-[78vh] max-w-full"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={fileUrl(runId, it.path)}
          alt={it.name ?? it.path}
          className="max-h-[78vh] max-w-full rounded-lg object-contain select-none"
        />
        <AnnotationOverlay annotations={it.annotations} />
      </div>
      <div
        className="flex items-center gap-3 text-xs text-white/80"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="cursor-pointer rounded-md px-2 py-1 hover:bg-white/15"
          onClick={() => onIndex((index - 1 + items.length) % items.length)}
        >
          ←
        </button>
        <span className="font-mono tabular-nums">
          {index + 1} / {items.length}
        </span>
        <button
          type="button"
          className="cursor-pointer rounded-md px-2 py-1 hover:bg-white/15"
          onClick={() => onIndex((index + 1) % items.length)}
        >
          →
        </button>
        <span className="max-w-[280px] truncate font-mono">
          {it.name ?? it.path.split('/').pop()}
        </span>
        <a
          href={fileUrl(runId, it.path)}
          target="_blank"
          rel="noreferrer"
          className="rounded-md px-2 py-1 underline-offset-2 hover:bg-white/15 hover:underline"
        >
          {t.originalImg} ↗
        </a>
        <button
          type="button"
          className="cursor-pointer rounded-md px-2 py-1 hover:bg-white/15"
          onClick={onClose}
        >
          ✕
        </button>
      </div>
    </div>
  )
}

/** 证据画廊抽屉：缩略图网格 + 点选 lightbox；ESC/遮罩关闭 */
function EvidenceDrawer({
  runId,
  view,
  onClose,
  t,
}: {
  runId: string
  view: { title: string; subtitle?: string; items: EvidenceItem[] } | null
  onClose: () => void
  t: E2eDict
}) {
  const [lb, setLb] = useState<number | null>(null)
  useEffect(() => {
    setLb(null)
  }, [view])
  return (
    <Sheet open={view !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-[min(920px,92vw)]">
        <SheetHeader>
          <SheetTitle>{view?.title}</SheetTitle>
          <SheetDescription>
            {view?.subtitle ? `${view.subtitle} · ` : ''}
            {view?.items.length ?? 0} {t.evidenceCount}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-2.5">
            {(view?.items ?? []).map((it, i) => {
              const img = isImageItem(it)
              const label = it.name ?? it.path.split('/').pop() ?? it.path
              return img ? (
                <button
                  key={it.path}
                  type="button"
                  className="group cursor-pointer overflow-hidden rounded-lg border bg-muted"
                  onClick={() => setLb(i)}
                  title={label}
                >
                  <span className="relative block">
                    <img
                      src={fileUrl(runId, it.path)}
                      alt={label}
                      loading="lazy"
                      className="aspect-video w-full object-cover transition-transform group-hover:scale-[1.03]"
                    />
                    <AnnotationOverlay annotations={it.annotations} />
                  </span>
                </button>
              ) : (
                <a
                  key={it.path}
                  href={fileUrl(runId, it.path)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-16 flex-col justify-center gap-0.5 rounded-lg border px-2.5 py-2 transition-colors hover:bg-muted"
                >
                  <span className="truncate font-mono text-[11.5px]">{label}</span>
                  <span className="truncate text-[10.5px] text-muted-foreground">
                    {it.type || it.path}
                  </span>
                </a>
              )
            })}
          </div>
        </div>
      </SheetContent>
      {view !== null && lb !== null && (
        <Lightbox
          runId={runId}
          items={view.items}
          index={lb}
          onIndex={setLb}
          onClose={() => setLb(null)}
          t={t}
        />
      )}
    </Sheet>
  )
}

const fetchJson = async <T,>(path: string): Promise<T> => {
  const res = await fetch(`${CONSOLE_BASE}${path}`)
  if (!res.ok) throw new Error(String(res.status))
  return (await res.json()) as T
}

/** e2e 管理台（React + shadcn）：用例为主视图 + 搜索过滤 + 执行历史展开。 */
export function E2eConsole({ lang }: { lang: Lang }) {
  const t = e2eT[lang]
  const [stats, setStats] = useState<E2eStats | null>(null)
  const [cases, setCases] = useState<CaseRow[]>([])
  const [conn, setConn] = useState<ConnState>('init')
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<'all' | 'passed' | 'failed' | 'broken' | 'flaky'>('all')
  const [expandedCase, setExpandedCase] = useState<string | null>(null)
  const [history, setHistory] = useState<Record<string, CaseRunRow[] | 'error' | undefined>>({})
  const [expandedRun, setExpandedRun] = useState<string | null>(null)
  const [runResults, setRunResults] = useState<
    Record<string, RunCaseResult[] | 'error' | undefined>
  >({})
  const [runPkgs, setRunPkgs] = useState<Record<string, RunPackage | undefined>>({})
  const [runAtts, setRunAtts] = useState<Record<string, RunAttachment[] | undefined>>({})
  const [evidenceView, setEvidenceView] = useState<{
    runId: string
    title: string
    subtitle?: string
    items: EvidenceItem[]
  } | null>(null)

  useEffect(() => {
    let alive = true
    Promise.all([
      fetchJson<E2eStats>('/api/e2e/stats'),
      fetchJson<{ cases: CaseRow[] }>('/api/e2e/cases').catch(() => ({ cases: [] as CaseRow[] })),
    ])
      .then(([s, c]) => {
        if (!alive) return
        setStats(s)
        setCases(c.cases)
        setConn('ok')
      })
      .catch(() => {
        if (!alive) return
        setConn('down')
      })
    return () => {
      alive = false
    }
  }, [])

  const flakySet = useMemo(() => new Set(stats?.flakyCases.map((f) => f.caseId) ?? []), [stats])

  const filtered = useMemo(
    () =>
      cases.filter((c) => {
        if (tab === 'passed' && c.lastStatus !== 'passed') return false
        if (tab === 'failed' && c.lastStatus !== 'failed') return false
        if (tab === 'broken' && c.lastStatus !== 'broken') return false
        if (tab === 'flaky' && !flakySet.has(c.caseId)) return false
        const q = query.trim().toLowerCase()
        if (q) {
          const hay =
            `${c.caseId} ${c.title} ${c.testplanName} ${c.envBaseUrl} ${c.gitBranch}`.toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      }),
    [cases, tab, query, flakySet],
  )

  const toggleRun = useCallback(
    (runId: string) => {
      setExpandedRun((prev) => (prev === runId ? null : runId))
      if (runResults[runId] !== undefined) return
      setRunResults((p) => ({ ...p, [runId]: undefined }))
      fetchJson<{
        run: { report: { results?: RunCaseResult[]; env?: { package?: RunPackage } } }
        attachments?: RunAttachment[]
      }>(`/api/e2e/runs/${encodeURIComponent(runId)}`)
        .then(({ run, attachments }) => {
          setRunResults((p) => ({ ...p, [runId]: run.report.results ?? [] }))
          setRunPkgs((p) => ({ ...p, [runId]: run.report.env?.package }))
          setRunAtts((p) => ({ ...p, [runId]: attachments ?? [] }))
        })
        .catch(() => setRunResults((p) => ({ ...p, [runId]: 'error' })))
    },
    [runResults],
  )

  const toggleCase = useCallback(
    (caseId: string) => {
      setExpandedCase((prev) => (prev === caseId ? null : caseId))
      if (history[caseId] !== undefined) return
      setHistory((p) => ({ ...p, [caseId]: undefined }))
      fetchJson<{ runs: CaseRunRow[] }>(`/api/e2e/cases/${encodeURIComponent(caseId)}`)
        .then(({ runs }) => setHistory((p) => ({ ...p, [caseId]: runs })))
        .catch(() => setHistory((p) => ({ ...p, [caseId]: 'error' })))
    },
    [history],
  )

  const runs = stats?.recentRuns ?? []
  const totals = runs.reduce(
    (a, r) => ({ passed: a.passed + r.passed, total: a.total + r.total }),
    {
      passed: 0,
      total: 0,
    },
  )
  const rate = totals.total ? Math.round((totals.passed / totals.total) * 100) : 0
  const cats = stats?.failureCategories ?? []
  const catMax = Math.max(1, ...cats.map((c) => c.count))
  const connBadge = {
    init: { label: t.connInit, cls: 'bg-muted text-muted-foreground' },
    ok: { label: t.connOk, cls: 'bg-success/12 text-success' },
    down: {
      label: conn === 'down' ? t.connDown : t.connNone,
      cls: 'bg-muted text-muted-foreground',
    },
  }
  const badge = conn === 'init' ? connBadge.init : conn === 'ok' ? connBadge.ok : connBadge.down

  return (
    <div className="pb-14">
      {/* 页头：单行——标题 + 内联指标 + 连接徽标 */}
      <div className="pt-[calc(3.25rem+18px)] pb-3.5">
        <div className="page-wrap flex items-center gap-4">
          <div className="flex flex-none items-baseline gap-2.5">
            <h1 className="text-base font-semibold tracking-tight">e2e</h1>
            <span className="text-[12.5px] text-subtle-foreground">{t.headTag}</span>
          </div>
          {conn === 'ok' && (
            <div className="flex min-w-0 items-center gap-4 overflow-hidden whitespace-nowrap text-[12.5px] text-muted-foreground">
              <span>
                <b className="font-semibold tabular-nums text-foreground">{rate}%</b> {t.metricRate}
              </span>
              <span>
                <b className="font-semibold tabular-nums text-foreground">{runs.length}</b>{' '}
                {t.metricRuns}
              </span>
              <span>
                <b className="font-semibold tabular-nums text-foreground">{flakySet.size}</b>{' '}
                {t.metricFlaky}
              </span>
              {cats.map((c) => (
                <span key={c.category}>
                  <b className="font-semibold tabular-nums text-foreground">{c.count}</b>{' '}
                  {t.reason[c.category] ?? c.category}
                </span>
              ))}
            </div>
          )}
          <Badge className={`ml-auto gap-1.5 font-normal ${badge.cls}`} variant="outline">
            <span
              className={`inline-block size-1.5 rounded-full ${conn === 'ok' ? 'bg-success' : 'bg-muted-foreground'}`}
            />
            {badge.label}
          </Badge>
        </div>
      </div>

      <div className="page-wrap flex flex-col gap-3.5">
        {/* 用例为主视图 */}
        <Card className="overflow-hidden gap-0">
          <div className="flex items-center gap-3 border-b px-5 py-2.5 max-md:flex-wrap">
            <div className="relative flex w-64 flex-none items-center max-md:w-full">
              <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.searchPh}
                autoComplete="off"
                className="h-8 rounded-lg border-transparent bg-muted pl-8 text-[12.5px] focus-visible:border-ring focus-visible:bg-background"
              />
            </div>
            <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
              <TabsList>
                {Object.entries(t.tabs).map(([key, label]) => (
                  <TabsTrigger key={key} value={key} className="px-2.5">
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <span className="ml-auto text-xs tabular-nums text-subtle-foreground">
              {t.lang === 'en' ? `${filtered.length} cases` : `${filtered.length} 个用例`}
            </span>
          </div>

          <MotionConfig reducedMotion="user">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            >
              {conn !== 'ok' ? (
                <div className="px-5 py-6 text-center text-sm text-muted-foreground">
                  {conn === 'init'
                    ? t.loading
                    : conn === 'down'
                      ? `${t.unreachA}${t.unreachB}`
                      : t.noCases}
                </div>
              ) : filtered.length === 0 ? (
                <div className="px-5 py-6 text-center text-sm text-muted-foreground">
                  {cases.length ? t.noMatch : t.noCases}
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      {t.thCases.map((h) => (
                        <TableHead key={h} className="px-3 text-xs">
                          {h}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((c) => (
                      <CaseRowView
                        key={c.caseId}
                        c={c}
                        t={t}
                        expanded={expandedCase === c.caseId}
                        history={history[c.caseId]}
                        onToggle={() => toggleCase(c.caseId)}
                      />
                    ))}
                  </TableBody>
                </Table>
              )}
            </motion.div>
          </MotionConfig>
        </Card>

        {/* Runs 流水 */}
        <Card className="gap-0 overflow-hidden">
          <div className="flex items-baseline gap-2.5 border-b px-5 py-3">
            <h2 className="text-[13px] font-semibold tracking-tight">{t.runs}</h2>
          </div>
          {runs.length === 0 ? (
            <div className="px-5 py-5 text-center text-sm text-muted-foreground">{t.noRuns}</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {t.thRuns.map((h) => (
                    <TableHead key={h} className="px-3 text-xs">
                      {h}
                    </TableHead>
                  ))}
                  <TableHead className="w-6" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((r) => (
                  <RunRowView
                    key={r.runId}
                    r={r}
                    t={t}
                    expanded={expandedRun === r.runId}
                    results={runResults[r.runId]}
                    pkg={runPkgs[r.runId]}
                    atts={runAtts[r.runId]}
                    onToggle={() => toggleRun(r.runId)}
                    onOpenEvidence={(title, subtitle, items) =>
                      setEvidenceView({ runId: r.runId, title, subtitle, items })
                    }
                  />
                ))}
              </TableBody>
            </Table>
          )}
        </Card>

        {/* Flaky 与归因 */}
        <Card className="gap-0 overflow-hidden">
          <div className="flex items-baseline gap-2.5 border-b px-5 py-3">
            <h2 className="text-[13px] font-semibold tracking-tight">{t.quality}</h2>
            <p className="text-xs text-subtle-foreground">{t.qualitySub}</p>
          </div>
          <div className="px-5 py-4">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {t.thFlaky.map((h) => (
                    <TableHead key={h} className="px-3 text-xs">
                      {h}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {(stats?.flakyCases ?? []).length ? (
                  stats!.flakyCases.map((f) => (
                    <TableRow key={f.caseId}>
                      <TableCell className="px-3">
                        <CaseLink id={f.caseId} title={f.title} url={f.testcaseUrl || f.testplanUrl} t={t} />
                      </TableCell>
                      <TableCell className="px-3 tabular-nums">{f.runs}</TableCell>
                      <TableCell className="px-3 tabular-nums">{f.failedRuns}</TableCell>
                      <TableCell className="px-3 tabular-nums">{f.statuses}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="px-3 py-4 text-center text-sm text-muted-foreground"
                    >
                      {t.noFlaky}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <div className="mt-4 grid gap-2">
              {cats.length ? (
                cats.map((c) => (
                  <div
                    key={c.category}
                    className="grid grid-cols-[120px_1fr_48px] items-center gap-3 text-[13px]"
                  >
                    <span>{t.reason[c.category] ?? c.category}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-muted">
                      <i
                        className="block h-full rounded-full bg-indigo"
                        style={{ width: `${Math.round((c.count / catMax) * 100)}%` }}
                      />
                    </span>
                    <span className="text-right tabular-nums text-muted-foreground">{c.count}</span>
                  </div>
                ))
              ) : (
                <div className="py-3 text-center text-sm text-muted-foreground">{t.noReasons}</div>
              )}
            </div>
          </div>
        </Card>

        <p className="mt-0.5 text-[12.5px] leading-relaxed text-subtle-foreground">{t.caption}</p>
      </div>
      {evidenceView !== null && (
        <EvidenceDrawer
          runId={evidenceView.runId}
          view={evidenceView}
          onClose={() => setEvidenceView(null)}
          t={t}
        />
      )}
    </div>
  )
}

/** Runs 流水行 + 展开该 run 的用例明细（report.results）。 */
function RunRowView({
  r,
  t,
  expanded,
  results,
  pkg,
  atts,
  onToggle,
  onOpenEvidence,
}: {
  r: E2eStats['recentRuns'][number]
  t: E2eDict
  expanded: boolean
  results: RunCaseResult[] | 'error' | undefined
  pkg: RunPackage | undefined
  atts: RunAttachment[] | undefined
  onToggle: () => void
  onOpenEvidence: (title: string, subtitle: string | undefined, items: EvidenceItem[]) => void
}) {
  return (
    <>
      <TableRow className="cursor-pointer" onClick={onToggle}>
        <TableCell className="px-3">
          <div className="flex items-center gap-1.5 font-mono text-xs">
            <ChevronRight
              className={`size-3.5 flex-none text-muted-foreground transition-transform ${expanded ? 'rotate-90' : ''}`}
            />
            {r.runId}
          </div>
        </TableCell>
        <TableCell className="px-3 tabular-nums">{fmtTime(r.startedAt)}</TableCell>
        <TableCell className="px-3">
          <Badge variant="secondary" className="font-normal">
            {r.origin}
          </Badge>
        </TableCell>
        <TableCell className="px-3 tabular-nums">{r.total}</TableCell>
        <TableCell className="px-3">
          <StatusDots r={r} t={t} />
        </TableCell>
        <TableCell className="px-3 font-mono text-xs">{hostOf(r.envBaseUrl)}</TableCell>
        <TableCell className="px-3">
          <VersionCell
            branch={r.gitBranch}
            commit={r.gitCommit}
            commitUrl={r.commitUrl}
            packageVersion={r.packageVersion}
            packageJobUrl={r.packageJobUrl}
            t={t}
          />
        </TableCell>
        <TableCell className="px-3 tabular-nums">{Math.round(r.durationMs / 1000)}s</TableCell>
        <TableCell className="px-3">
          <UploaderCell uploader={r.uploader} />
        </TableCell>
        <TableCell className="px-3">
          <Badge
            variant={r.visibility === 'public' ? 'success' : 'secondary'}
            className="font-normal"
          >
            {r.visibility}
          </Badge>
        </TableCell>
      </TableRow>
      {expanded && (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={t.thRuns.length + 1} className="bg-card px-5 pb-4">
            {results === undefined ? (
              <div className="py-3 text-sm text-muted-foreground">{t.loading}</div>
            ) : results === 'error' ? (
              <div className="py-3 text-sm text-danger">{t.runDetailFail}</div>
            ) : results.length === 0 ? (
              <div className="py-3 text-sm text-muted-foreground">{t.noCases}</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {t.thDetail.map((h) => (
                      <TableHead key={h} className="px-2.5 py-1.5 text-[11px]">
                        {h}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {results.map((c) => (
                    <TableRow key={c.caseId}>
                      <TableCell className="px-2.5 py-1.5">
                        <CaseLink id={c.caseId} url={c.testcaseUrl || r.testplanUrl} t={t} />
                      </TableCell>
                      <TableCell className="px-2.5 py-1.5 text-[12.5px]">
                        {c.title || '—'}
                      </TableCell>
                      <TableCell
                        className={`px-2.5 py-1.5 text-[12.5px] ${c.status === 'passed' ? 'text-success' : c.status === 'failed' || c.status === 'broken' ? 'text-danger' : ''}`}
                      >
                        {t.status[c.status] ?? c.status}
                        {c.attempts && c.attempts > 1 ? ` ×${c.attempts}` : ''}
                      </TableCell>
                      <TableCell className="px-2.5 py-1.5 text-[12.5px]">
                        {(() => {
                          const cat =
                            typeof c.failure?.classification === 'string'
                              ? c.failure.classification
                              : c.failure?.classification?.category
                          return cat ? (t.reason[cat] ?? cat) : '—'
                        })()}
                      </TableCell>
                      <TableCell className="px-2.5 py-1.5 font-mono text-xs">
                        {(() => {
                          const d = c.failure?.defect
                          const shortId = typeof d === 'string' ? d : d?.shortId
                          const url = typeof d === 'string' ? undefined : d?.url
                          if (!shortId) return '—'
                          return url ? (
                            <a
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              title={t.viewDefect}
                              className="text-muted-foreground transition-colors hover:text-foreground hover:underline underline-offset-2"
                            >
                              {shortId}
                            </a>
                          ) : (
                            shortId
                          )
                        })()}
                      </TableCell>
                      <TableCell className="px-2.5 py-1.5">
                        <EvidenceChip
                          count={evidenceOf(c).length}
                          onClick={() =>
                            onOpenEvidence(c.title || c.caseId, c.caseId, evidenceOf(c))
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {(() => {
              // 未挂到任何用例的 run 级附件（如整段视频/日志）：数量芯片收进同一抽屉
              const used = new Set(
                results === 'error' || results === undefined
                  ? []
                  : results.flatMap((c) => evidenceOf(c).map((e) => e.path)),
              )
              const orphans = (atts ?? []).filter((a) => !used.has(a.path))
              if (orphans.length === 0) return null
              return (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
                  <span className="font-medium">{t.runLevelEvidence}</span>
                  <EvidenceChip
                    count={orphans.length}
                    onClick={() => onOpenEvidence(t.runLevelEvidence, r.runId, orphans)}
                  />
                </div>
              )
            })()}
            {pkg ? <PackageVerifyPanel pkg={pkg} t={t} /> : null}
          </TableCell>
        </TableRow>
      )}
    </>
  )
}

/** 用例行 + 展开执行历史（每次执行带测试计划/环境/版本/归因缺陷）。 */
function CaseRowView({
  c,
  t,
  expanded,
  history,
  onToggle,
}: {
  c: CaseRow
  t: E2eDict
  expanded: boolean
  history: CaseRunRow[] | 'error' | undefined
  onToggle: () => void
}) {
  return (
    <>
      <TableRow className="cursor-pointer" onClick={onToggle}>
        <TableCell className="px-3">
          <div className="flex items-center gap-1.5">
            <ChevronRight
              className={`size-4 flex-none text-muted-foreground transition-transform ${expanded ? 'rotate-90' : ''}`}
            />
          <CaseLink id={c.caseId} title={c.title} url={c.testcaseUrl || c.testplanUrl} t={t} />
          </div>
        </TableCell>
        <TableCell className="px-3">
          <PlanCell name={c.testplanName} id={c.testplanId} url={c.testplanUrl} t={t} />
        </TableCell>
        <TableCell className="px-3 font-mono text-xs">{hostOf(c.envBaseUrl)}</TableCell>
        <TableCell className="px-3">
          <VersionCell branch={c.gitBranch} commit={c.gitCommit} commitUrl={c.commitUrl} t={t} />
        </TableCell>
        <TableCell className="px-3 text-[12.5px]">
          <StatusDot status={c.lastStatus} t={t} />
        </TableCell>
        <TableCell className="px-3 tabular-nums">
          {c.runs}
          {c.failedRuns ? (
            <span className="text-danger">{` · ${c.failedRuns} ${t.status.failed}`}</span>
          ) : null}
        </TableCell>
        <TableCell className="px-3">
          <UploaderCell uploader={c.uploader} />
        </TableCell>
        <TableCell className="px-3 whitespace-nowrap text-[12.5px] text-muted-foreground">
          {fmtRel(c.lastStartedAt, t)}
        </TableCell>
      </TableRow>
      {expanded && (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={t.thCases.length} className="bg-card px-5 pb-4">
            {history === undefined ? (
              <div className="py-3 text-sm text-muted-foreground">{t.loading}</div>
            ) : history === 'error' ? (
              <div className="py-3 text-sm text-danger">{t.detailFail}</div>
            ) : (
              <div className="pt-1">
                <div className="mb-2.5 text-xs text-subtle-foreground">
                  {t.thCases[6]}{' '}
                  <b className="font-medium text-muted-foreground">
                    {history[0]?.uploader?.nick || history[0]?.uploader?.unionId || '—'}
                  </b>
                  {' · '}
                  {history.length} {t.metricRuns}
                </div>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      {t.thHistory.map((h) => (
                        <TableHead key={h} className="px-2.5 py-1.5 text-[11px]">
                          {h}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.map((r) => (
                      <TableRow key={`${r.runId}`}>
                        <TableCell className="px-2.5 py-1.5 font-mono text-xs">{r.runId}</TableCell>
                        <TableCell className="px-2.5 py-1.5 tabular-nums">
                          {fmtTime(r.startedAt)}
                        </TableCell>
                        <TableCell className="px-2.5 py-1.5">
                          <PlanCell
                            name={r.testplanName}
                            id={r.testplanId}
                            url={r.testplanUrl}
                            t={t}
                          />
                        </TableCell>
                        <TableCell className="px-2.5 py-1.5 font-mono text-xs">
                          {hostOf(r.envBaseUrl)}
                        </TableCell>
                        <TableCell className="px-2.5 py-1.5">
                          <VersionCell
                            branch={r.gitBranch}
                            commit={r.gitCommit}
                            commitUrl={r.commitUrl}
                            t={t}
                          />
                        </TableCell>
                        <TableCell
                          className={`px-2.5 py-1.5 text-[12.5px] ${r.status === 'passed' ? 'text-success' : r.status === 'failed' || r.status === 'broken' ? 'text-danger' : ''}`}
                        >
                          {t.status[r.status] ?? r.status}
                          {r.attempts > 1 ? ` ×${r.attempts}` : ''}
                        </TableCell>
                        <TableCell className="px-2.5 py-1.5 text-[12.5px]">
                          {r.failureCategory
                            ? (t.reason[r.failureCategory] ?? r.failureCategory)
                            : '—'}
                          {r.defectShortId ? (
                            <span className={`font-mono text-xs${r.failureCategory ? ' ·' : ''}`}>
                              {' '}
                              {r.defectUrl ? (
                                <a
                                  href={r.defectUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  title={t.viewDefect}
                                  className="text-muted-foreground transition-colors hover:text-foreground hover:underline underline-offset-2"
                                >
                                  {r.defectShortId}
                                </a>
                              ) : (
                                r.defectShortId
                              )}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="px-2.5 py-1.5 tabular-nums">
                          {Math.round(r.durationMs / 1000)}s
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TableCell>
        </TableRow>
      )}
    </>
  )
}
