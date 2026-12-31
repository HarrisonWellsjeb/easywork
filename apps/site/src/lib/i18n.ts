/** 站点双语字典与公共类型（Next 迁移自 Astro 组件内联字典）。 */
export type Lang = 'zh' | 'en'

export type Visibility = 'public' | 'internal'

export interface Uploader {
  unionId: string
  nick: string
  avatarUrl: string
}

/** runs 表摘要（console RunSummary）。 */
export interface RunSummary {
  runId: string
  origin: string
  title: string
  runnerName: string
  engine: string
  testplanId: string
  /** 测试计划 web 链接（testplan.url 或由 testplanId 构造），空 = 无计划上下文 */
  testplanUrl: string
  testplanProjectId: string
  envBaseUrl: string
  startedAt: string
  finishedAt: string
  durationMs: number
  gitBranch: string
  gitCommit: string
  /** 提交 web 链接（env.commitUrl），空 = 未上报 */
  commitUrl: string
  /** 环境整包版本（env.package.version），空 = 未上报 */
  packageVersion: string
  /** 整包构建任务链接（env.package.jobUrl），空 = 未上报 */
  packageJobUrl: string
  total: number
  passed: number
  failed: number
  broken: number
  skipped: number
  visibility: Visibility
  uploader: Uploader | null
  uploadedAt: string
}

/** 用例聚合行（console CaseRow）。 */
export interface CaseRow {
  caseId: string
  title: string
  runs: number
  failedRuns: number
  lastStatus: string
  lastRunId: string
  lastStartedAt: string
  lastDurationMs: number
  lastOrigin: string
  envBaseUrl: string
  gitBranch: string
  gitCommit: string
  /** 提交 web 链接（env.commitUrl），空 = 未上报 */
  commitUrl: string
  testplanId: string
  testplanName: string
  /** 测试计划 web 链接（testplan.url），空 = 未上报 */
  testplanUrl: string
  /** 执行用例深链（打开 TB 内该用例 Modal），空 = 无计划上下文 */
  testcaseUrl: string
  uploader: Uploader | null
}

/** 用例单次执行（console CaseRunRow）。 */
export interface CaseRunRow {
  runId: string
  runTitle: string
  origin: string
  visibility: Visibility
  startedAt: string
  caseId: string
  status: string
  durationMs: number
  attempts: number
  failureCategory: string
  defectShortId: string
  /** 归因缺陷的 TB 链接（failure.defect.url），空 = 未回填 */
  defectUrl: string
  envBaseUrl: string
  gitBranch: string
  gitCommit: string
  /** 提交 web 链接（env.commitUrl），空 = 未上报 */
  commitUrl: string
  testplanId: string
  testplanName: string
  /** 测试计划 web 链接（testplan.url），空 = 未上报 */
  testplanUrl: string
  /** 执行用例深链（打开 TB 内该用例 Modal），空 = 无计划上下文 */
  testcaseUrl: string
  uploader: Uploader | null
}

export interface FlakyRow {
  caseId: string
  /** 最近一次执行的用例标题 */
  title: string
  /** 最近一次执行的测试计划 web 链接（testplan.url），空 = 无计划上下文 */
  testplanUrl: string
  /** 执行用例深链（打开 TB 内该用例 Modal），空 = 无计划上下文 */
  testcaseUrl: string
  runs: number
  failedRuns: number
  statuses: number
}

export interface FailureCategory {
  category: string
  count: number
}

export interface E2eStats {
  recentRuns: RunSummary[]
  flakyCases: FlakyRow[]
  failureCategories: FailureCategory[]
}

/** console API 同源前缀（next rewrites 代理到 easywork-console）。 */
export const CONSOLE_BASE = '/console'

export const e2eT = {
  zh: {
    headTag: '证据链管理台',
    connInit: '连接中',
    connOk: '已连接',
    connDown: '未连接',
    connNone: '未配置',
    viewCommit: '查看提交',
    viewDefect: '查看缺陷',
    viewPlan: '查看测试计划',
    viewCase: '在 Teambition 打开用例',
    viewBuild: '查看构建',
    pkgTitle: '整包与环境核对',
    pkgIntact: '整包完整',
    pkgTampered: '环境有改动',
    pkgDownload: '整包下载',
    thPkg: ['组件', '期望', '实际', '比对'],
    metricRate: '通过率',
    metricRuns: 'runs',
    metricFlaky: 'flaky',
    searchPh: '搜索用例 / 计划 / 环境 / 分支…',
    tabs: {
      all: '全部',
      passed: '通过',
      failed: '失败',
      broken: '环境异常',
      flaky: 'Flaky',
    } as Record<string, string>,
    thCases: ['用例', '测试计划', '环境', '版本', '最近结果', '执行', '上报人', '最近执行'],
    thHistory: ['Run', '时间', '测试计划', '环境', '版本', '结果', '归因 / 缺陷', '时长'],
    thRuns: ['Run', '时间', '来源', '用例', '状态', '环境', '版本', '时长', '上报人'],
    thFlaky: ['用例', '执行数', '失败数', '状态数'],
    thDetail: ['用例', '标题', '结果', '归因', '缺陷', '证据'],
    runLevelEvidence: 'run 级附件（未挂到具体用例）',
    evidenceCount: '项证据',
    originalImg: '原图',
    noCases:
      '还没有用例。在项目里跑完 e2e 后由 agent 上报（e2e_upload_report），标记 public 的会出现在这里。',
    noMatch: '没有匹配的用例',
    planAdhoc: 'ad-hoc',
    quality: 'Flaky 与归因',
    qualitySub: '跨 run 状态漂移或重跑命中的用例；失败按 bug / 环境 / 用例债归因计数。',
    runs: 'Runs',
    noRuns: '还没有入库的 run。',
    noFlaky: '无 flaky 信号',
    noReasons: '无失败归因记录',
    status: { passed: '通过', failed: '失败', broken: '环境异常', skipped: '跳过' } as Record<
      string,
      string
    >,
    reason: {
      bug: '产品缺陷',
      environment: '环境',
      flaky: '偶发',
      'test-error': '用例债',
      'product-change': '需求变更',
      uncategorized: '未归因',
    } as Record<string, string>,
    loading: '载入中…',
    unreachA: '管理台服务暂未连接',
    unreachB:
      '，稍后会自动重试；连接后这里展示已入库的 public run。（部署提示：运行 apps/console 并配置 EASYWORK_CONSOLE_URL）',
    detailFail: '该用例历史载入失败',
    runDetailFail: '该 run 详情载入失败',
    relNow: '刚刚',
    unitMin: '分钟前',
    unitHour: '小时前',
    unitDay: '天前',
    lang: 'zh' as Lang,
    caption:
      '数据来源：各项目 agent 经 e2e_upload_report 上报至 easywork 管理台 · schema 见 skills/testplan/REPORT_SCHEMA.md · 匿名视图仅含 public run',
  },
  en: {
    headTag: 'Evidence console',
    connInit: 'Connecting',
    connOk: 'Connected',
    connDown: 'Not connected',
    connNone: 'Not configured',
    viewCommit: 'View commit',
    viewDefect: 'View defect',
    viewPlan: 'View test plan',
    viewCase: 'Open case in Teambition',
    viewBuild: 'View build',
    pkgTitle: 'Package & environment verification',
    pkgIntact: 'Package intact',
    pkgTampered: 'Environment modified',
    pkgDownload: 'Package downloads',
    thPkg: ['Component', 'Expected', 'Actual', 'Match'],
    metricRate: 'pass rate',
    metricRuns: 'runs',
    metricFlaky: 'flaky',
    searchPh: 'Search cases, plans, envs, branches…',
    tabs: {
      all: 'All',
      passed: 'Passed',
      failed: 'Failed',
      broken: 'Broken',
      flaky: 'Flaky',
    } as Record<string, string>,
    thCases: ['Case', 'Test plan', 'Env', 'Version', 'Last result', 'Runs', 'Uploader', 'Last run'],
    thHistory: [
      'Run',
      'Time',
      'Test plan',
      'Env',
      'Version',
      'Result',
      'Attribution / defect',
      'Duration',
    ],
    thRuns: ['Run', 'Time', 'Source', 'Cases', 'Status', 'Env', 'Version', 'Duration', 'Uploader'],
    thFlaky: ['Case', 'Runs', 'Failed runs', 'Statuses'],
    thDetail: ['Case', 'Title', 'Result', 'Attribution', 'Defect', 'Evidence'],
    runLevelEvidence: 'Run-level attachments (not bound to a case)',
    evidenceCount: 'evidence items',
    originalImg: 'Original',
    noCases:
      'No cases yet. After an e2e run, the agent uploads it via e2e_upload_report; runs marked public appear here.',
    noMatch: 'No matching cases',
    planAdhoc: 'ad-hoc',
    quality: 'Flaky & attribution',
    qualitySub:
      'Cases whose status drifts across runs or that hit retries (flaky suspects); failures counted by bug / environment / test debt.',
    runs: 'Runs',
    noRuns: 'No runs stored yet.',
    noFlaky: 'No flaky signals',
    noReasons: 'No failure records',
    status: { passed: 'passed', failed: 'failed', broken: 'broken', skipped: 'skipped' } as Record<
      string,
      string
    >,
    reason: {
      bug: 'Product defect',
      environment: 'Environment',
      flaky: 'Flaky',
      'test-error': 'Test debt',
      'product-change': 'Requirement change',
      uncategorized: 'Uncategorized',
    } as Record<string, string>,
    loading: 'Loading…',
    unreachA: 'Console service not connected',
    unreachB:
      ', retrying automatically; stored public runs will show up here. (Deploy note: run apps/console and set EASYWORK_CONSOLE_URL)',
    detailFail: 'Failed to load case history',
    runDetailFail: 'Failed to load run detail',
    relNow: 'just now',
    unitMin: 'm',
    unitHour: 'h',
    unitDay: 'd',
    lang: 'en' as Lang,
    caption:
      'Source: agents upload via e2e_upload_report to the easywork console · schema: skills/testplan/REPORT_SCHEMA.md · anonymous view = public runs only',
  },
}

export type E2eDict = (typeof e2eT)['zh']

/** 状态色（Tailwind 类，双主题一致）。 */
export const STATUS_COLOR: Record<string, string> = {
  passed: 'bg-success',
  failed: 'bg-danger',
  broken: 'bg-warning',
  skipped: 'bg-subtle-foreground',
}

export const fmtTime = (iso: string) => {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export const fmtRel = (iso: string, t: E2eDict) => {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  const s = (Date.now() - d.getTime()) / 1000
  const rel = (n: number, unit: string) => (t.lang === 'en' ? `${n}${unit} ago` : `${n} ${unit}`)
  if (s < 60) return t.relNow
  if (s < 3600) return rel(Math.floor(s / 60), t.unitMin)
  if (s < 86400) return rel(Math.floor(s / 3600), t.unitHour)
  if (s < 604800) return rel(Math.floor(s / 86400), t.unitDay)
  return fmtTime(iso)
}

export const hostOf = (url: string) => {
  if (!url) return '—'
  try {
    return new URL(url).host
  } catch {
    return url
  }
}
