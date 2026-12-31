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
import { MotionConfig, motion } from 'motion/react'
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
  /** schema v1：用例级证据（name/path/type）；path 为 run 内相对路径（attachments/...） */
  attachments?: Array<{ name?: string; path: string; type?: string }>
  /** schema v1：步骤级证据相对路径 */
  steps?: Array<{ evidence?: string[] }>
}

/** run 详情响应的附件账目（console attachments 表） */
interface RunAttachment {
  path: string
  contentType?: string
  size?: number
}

/** 汇总一个用例结果的证据路径（用例级 attachments 去重 + 步骤级 evidence） */
function evidenceOf(c: RunCaseResult): Array<{ path: string; name?: string; type?: string }> {
  const out: Array<{ path: string; name?: string; type?: string }> = []
  const seen = new Set<string>()
  for (const a of c.attachments ?? []) {
    if (!a.path || seen.has(a.path)) continue
    seen.add(a.path)
    out.push(a)
  }
  for (const s of c.steps ?? []) {
    for (const p of s.evidence ?? []) {
      if (!p || seen.has(p)) continue
      seen.add(p)
      out.push({ path: p })
    }
  }
  return out
}

/** 证据文件 URL：同源 /console 代理 → console /files/:runId/<path> */
const fileUrl = (runId: string, path: string): string =>
  `${CONSOLE_BASE}/files/${encodeURIComponent(runId)}/${path.split('/').map(encodeURIComponent).join('/')}`

const IMAGE_RE = /\.(png|jpe?g|webp|gif|bmp|svg)$/i

/** 证据条：图片缩略图（懒加载、点击看原图）/ 其他附件为文件名链接 */
function EvidenceStrip({
  runId,
  items,
}: {
  runId: string
  items: Array<{ path: string; name?: string; type?: string }>
}) {
  if (items.length === 0) return <span className="text-muted-foreground">—</span>
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {items.map((it) => {
        const url = fileUrl(runId, it.path)
        const label = it.name || it.path.split('/').pop() || it.path
        const isImage =
          (it.type && it.type.startsWith('image/')) || (!it.type && IMAGE_RE.test(it.path))
        return isImage ? (
          <a key={it.path} href={url} target="_blank" rel="noreferrer" title={label}>
            <img
              src={url}
              alt={label}
              loading="lazy"
              className="h-14 w-20 rounded-md border bg-muted object-cover transition-transform hover:scale-[1.04]"
            />
          </a>
        ) : (
          <a
            key={it.path}
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:text-foreground"
          >
            {label}
          </a>
        )
      })}
    </span>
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
                      <TableCell className="px-3 font-mono text-xs">{f.caseId}</TableCell>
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
}: {
  r: E2eStats['recentRuns'][number]
  t: E2eDict
  expanded: boolean
  results: RunCaseResult[] | 'error' | undefined
  pkg: RunPackage | undefined
  atts: RunAttachment[] | undefined
  onToggle: () => void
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
                      <TableCell className="px-2.5 py-1.5 font-mono text-xs">{c.caseId}</TableCell>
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
                        <EvidenceStrip runId={r.runId} items={evidenceOf(c)} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {(() => {
              // 未挂到任何用例的 run 级附件（如整段视频/日志）：补充列出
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
                  <EvidenceStrip runId={r.runId} items={orphans} />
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
            <div className="leading-snug">
              <div className="font-mono text-[11px] text-subtle-foreground">{c.caseId}</div>
              <div className="text-[13px]">{c.title}</div>
            </div>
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
