import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { buildTbCaseUrl, buildTbPlanUrl } from '@easywork/shared'
import type { E2eReportDoc, E2eResultDoc, PackageRecordDoc } from './validate'
import type { Visibility } from './config'

/** 整包登记行（packages 表）。 */
export interface PackageRow {
  name: string
  version: string
  buildTime: string
  jobUrl: string
  buildNumber: number | null
  /** 上报原文（透传 JSON） */
  raw: string
  uploadedAt: string
}

/** runs 表摘要行（不含 report 原文）。 */
export interface RunSummary {
  runId: string
  origin: string
  title: string
  runnerName: string
  engine: string
  testplanId: string
  /** 测试计划 web 链接（testplan.url）；空 = 未上报 */
  testplanUrl: string
  startedAt: string
  finishedAt: string
  durationMs: number
  gitBranch: string
  gitCommit: string
  /** 提交 web 链接（env.commitUrl）；空 = 未上报 */
  commitUrl: string
  /** 执行环境入口（report.env.baseUrl）；空 = 未上报 */
  envBaseUrl: string
  /** 环境整包版本（env.package.version）；空 = 未上报 */
  packageVersion: string
  /** 整包构建任务链接（env.package.jobUrl）；空 = 未上报 */
  packageJobUrl: string
  testplanProjectId: string
  total: number
  passed: number
  failed: number
  broken: number
  skipped: number
  visibility: Visibility
  /** 上报人（钉钉校验后的 {unionId, nick, avatarUrl}）；null = 匿名上报 */
  uploader: { unionId: string; nick: string; avatarUrl: string } | null
  uploadedAt: string
}

/** runs 表整行（含 report.json 原文）。 */
export interface RunRow extends RunSummary {
  report: string
  updatedAt: string
}

export interface AttachmentRow {
  runId: string
  path: string
  size: number
  contentType: string
  uploadedAt: string
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS runs (
  pk INTEGER PRIMARY KEY,
  run_id TEXT NOT NULL UNIQUE,
  origin TEXT,
  title TEXT,
  runner_kind TEXT,
  runner_name TEXT,
  engine TEXT,
  testplan_id TEXT,
  testplan_project_id TEXT,
  env_base_url TEXT,
  git_branch TEXT,
  git_commit TEXT,
  commit_url TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  total INTEGER NOT NULL,
  passed INTEGER NOT NULL,
  failed INTEGER NOT NULL,
  broken INTEGER NOT NULL,
  skipped INTEGER NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'internal',
  uploader TEXT,
  report TEXT NOT NULL,
  uploaded_at TEXT NOT NULL,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_runs_started ON runs(started_at DESC);
CREATE TABLE IF NOT EXISTS results (
  pk INTEGER PRIMARY KEY,
  run_pk INTEGER NOT NULL REFERENCES runs(pk) ON DELETE CASCADE,
  run_id TEXT NOT NULL,
  case_id TEXT NOT NULL,
  title TEXT,
  group_path TEXT,
  priority INTEGER,
  status TEXT NOT NULL,
  started_at TEXT,
  duration_ms INTEGER,
  attempts INTEGER,
  failure_category TEXT,
  failure_reason TEXT,
  defect_short_id TEXT,
  defect_url TEXT,
  defect_tb_task_id TEXT,
  verification_method TEXT
);
CREATE INDEX IF NOT EXISTS idx_results_case ON results(case_id, run_id);
CREATE INDEX IF NOT EXISTS idx_results_run ON results(run_pk);
CREATE TABLE IF NOT EXISTS attachments (
  pk INTEGER PRIMARY KEY,
  run_id TEXT NOT NULL,
  path TEXT NOT NULL,
  size INTEGER NOT NULL,
  content_type TEXT,
  uploaded_at TEXT NOT NULL,
  UNIQUE(run_id, path)
);
CREATE TABLE IF NOT EXISTS packages (
  pk INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  build_time TEXT NOT NULL,
  job_url TEXT,
  build_number INTEGER,
  raw TEXT NOT NULL,
  uploaded_at TEXT NOT NULL,
  UNIQUE(name, version, build_time)
);
`

interface RunUpsertCols {
  runId: string
  origin: string | null
  title: string | null
  runnerKind: string
  runnerName: string | null
  engine: string
  testplanId: string | null
  testplanProjectId: string | null
  envBaseUrl: string | null
  gitBranch: string | null
  gitCommit: string | null
  commitUrl: string | null
  startedAt: string
  finishedAt: string
  durationMs: number
  summary: E2eReportDoc['summary']
  visibility: Visibility
  /** 上报人身份（钉钉校验后的 JSON 串 {nick, unionId}）；null = 匿名上报 */
  uploader: string | null
  report: string
}

const RUN_COLS = `run_id, origin, title, runner_kind, runner_name, engine, testplan_id,
  testplan_project_id, env_base_url, git_branch, git_commit, commit_url, started_at, finished_at,
  duration_ms, total, passed, failed, broken, skipped, visibility, uploader, report, uploaded_at, updated_at`

/** 行对象 → RunSummary/RunRow（snake_case 列 → camelCase 字段）。 */
const parseUploader = (
  raw: unknown,
): { unionId: string; nick: string; avatarUrl: string } | null => {
  if (typeof raw !== 'string' || !raw) return null
  try {
    const v = JSON.parse(raw) as Record<string, unknown>
    if (typeof v !== 'object' || v === null) return null
    return {
      unionId: String(v['unionId'] ?? ''),
      nick: String(v['nick'] ?? ''),
      avatarUrl: String(v['avatarUrl'] ?? ''),
    }
  } catch {
    return null
  }
}

const mapRun = (row: Record<string, unknown>): RunRow => ({
  packageVersion: (row['package_version'] as string) ?? '',
  packageJobUrl: (row['package_job_url'] as string) ?? '',
  runId: String(row['run_id']),
  origin: (row['origin'] as string) ?? 'testplan',
  title: (row['title'] as string) ?? '',
  runnerName: (row['runner_name'] as string) ?? '',
  engine: (row['engine'] as string) ?? '',
  testplanId: (row['testplan_id'] as string) ?? '',
  testplanUrl:
    (row['testplan_url'] as string) ||
    buildTbPlanUrl(
      row['testplan_project_id'] as string | null,
      row['testplan_id'] as string | null,
    ),
  startedAt: String(row['started_at']),
  finishedAt: String(row['finished_at']),
  durationMs: Number(row['duration_ms']),
  gitBranch: (row['git_branch'] as string) ?? '',
  gitCommit: (row['git_commit'] as string) ?? '',
  commitUrl: (row['commit_url'] as string) ?? '',
  envBaseUrl: (row['env_base_url'] as string) ?? '',
  testplanProjectId: (row['testplan_project_id'] as string) ?? '',
  total: Number(row['total']),
  passed: Number(row['passed']),
  failed: Number(row['failed']),
  broken: Number(row['broken']),
  skipped: Number(row['skipped']),
  visibility: row['visibility'] as Visibility,
  uploader: parseUploader(row['uploader']),
  report: String(row['report']),
  uploadedAt: String(row['uploaded_at']),
  updatedAt: (row['updated_at'] as string) ?? '',
})

const mapAttachment = (row: Record<string, unknown>): AttachmentRow => ({
  runId: String(row['run_id']),
  path: String(row['path']),
  size: Number(row['size']),
  contentType: (row['content_type'] as string) ?? '',
  uploadedAt: String(row['uploaded_at']),
})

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
  /** 失败归因缺陷的 TB 链接（failure.defect.url），空 = 未回填 */
  defectUrl: string
  /** 该次执行所在 run 的环境入口（report.env.baseUrl） */
  envBaseUrl: string
  gitBranch: string
  gitCommit: string
  /** 提交 web 链接（env.commitUrl），空 = 未上报 */
  commitUrl: string
  testplanId: string
  /** report.testplan.name 快照（json_extract），空 = 未上报或 ad-hoc */
  testplanName: string
  /** 测试计划 web 链接（testplan.url），空 = 未上报 */
  testplanUrl: string
  /** 执行用例深链（打开 TB 内该用例 Modal），空 = 无计划上下文 */
  testcaseUrl: string
  uploader: { unionId: string; nick: string; avatarUrl: string } | null
}

/** 用例聚合行（listCases）：以用例为主键，附最近一次执行的 run 上下文。 */
export interface CaseRow {
  caseId: string
  /** 最近一次执行的用例标题 */
  title: string
  /** 覆盖 run 数 */
  runs: number
  /** failed/broken 的执行次数 */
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
  uploader: { unionId: string; nick: string; avatarUrl: string } | null
}

export interface FlakyRow {
  caseId: string
  /** 最近一次执行的用例标题 */
  title: string
  /** 最近一次执行的测试计划 web 链接（testplan.url），空 = 未上报 */
  testplanUrl: string
  /** 执行用例深链（打开 TB 内该用例 Modal），空 = 无计划上下文 */
  testcaseUrl: string
  runs: number
  failedRuns: number
  statuses: number
}

export interface HubStore {
  /** 按 runId 幂等入库（upsert）；重复上报覆盖摘要与 results 展开，保留首次 uploaded_at 与已有 visibility（除非显式传参） */
  upsertRun: (
    doc: E2eReportDoc,
    visibility?: Visibility,
    uploader?: { unionId: string; nick: string; avatarUrl: string } | null,
  ) => { runId: string; created: boolean; results: number }
  getRun: (runId: string) => RunRow | null
  listRuns: (opts?: { limit?: number; origin?: string; visibility?: Visibility }) => RunSummary[]
  /** caseId 跨 run 序列（趋势/flaky 原料），按 run started_at 倒序 */
  listCaseRuns: (caseId: string) => CaseRunRow[]
  /** 用例聚合列表（每 caseId 一行，附最近执行的 run 上下文），按最近执行倒序 */
  listCases: (visibility?: Visibility) => CaseRow[]
  /** flaky 候选：跨 run 状态不一致或 attempts>1 的 caseId（附最近执行标题与计划链接，visibility 过滤可选） */
  flakyCases: (visibility?: Visibility) => FlakyRow[]
  /** 失败归因分布（failed/broken 的 classification.category 计数） */
  failureCategories: (visibility?: Visibility) => Array<{ category: string; count: number }>
  /** 附件账目单条（文件服务的 content-type 来源） */
  getAttachmentMeta: (runId: string, path: string) => AttachmentRow | null
  /** 附件账目（幂等，同路径覆盖） */
  recordAttachment: (runId: string, path: string, size: number, contentType?: string) => void
  listAttachments: (runId: string) => AttachmentRow[]
  /** 整包登记（幂等：name+version+buildTime 唯一，重复上报覆盖 raw） */
  upsertPackage: (doc: PackageRecordDoc) => { name: string; version: string; created: boolean }
  /** 整包登记列表（按上报时间倒序） */
  listPackages: (limit?: number) => PackageRow[]
  close: () => void
}

/**
 * 缺陷链接兜底合成：上报 defect 缺 url 但有 tbTaskId 时按模板补链接。
 * @param template 模板（{tbTaskId} {shortId} 占位符），空 = 禁用兜底
 * @param defect schema 的 failure.defect 对象
 */
export const composeDefectUrl = (
  template: string,
  defect: { tbTaskId?: string; shortId?: string } | undefined,
): string => {
  if (!template || !defect?.tbTaskId) return ''
  return template
    .replaceAll('{tbTaskId}', defect.tbTaskId)
    .replaceAll('{shortId}', defect.shortId ?? '')
}

/**
 * 创建 hub 存储层。SQLite（node:sqlite 内置模块），WAL 模式。
 * @param dbFile 库文件路径（目录不存在自动创建）
 */
export const createHubStore = (
  dbFile: string,
  options?: { defectUrlTemplate?: string },
): HubStore => {
  mkdirSync(dirname(dbFile), { recursive: true })
  const db = new DatabaseSync(dbFile)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
  db.exec(SCHEMA)
  // 旧库迁移：commit_url / defect_tb_task_id 为 v1 schema 增量字段（env.commitUrl / defect.tbTaskId）
  for (const ddl of [
    'ALTER TABLE runs ADD COLUMN commit_url TEXT',
    'ALTER TABLE results ADD COLUMN defect_tb_task_id TEXT',
  ]) {
    try {
      db.exec(ddl)
    } catch {
      /* 列已存在 */
    }
  }
  const defectUrlTemplate = options?.defectUrlTemplate ?? ''

  const upsertRunStmt = db.prepare(
    `INSERT INTO runs (${RUN_COLS}) VALUES
     (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(run_id) DO UPDATE SET
       origin=excluded.origin, title=excluded.title, runner_kind=excluded.runner_kind,
       runner_name=excluded.runner_name, engine=excluded.engine, testplan_id=excluded.testplan_id,
       testplan_project_id=excluded.testplan_project_id, env_base_url=excluded.env_base_url,
       git_branch=excluded.git_branch, git_commit=excluded.git_commit, commit_url=excluded.commit_url,
       started_at=excluded.started_at, finished_at=excluded.finished_at,
       duration_ms=excluded.duration_ms, total=excluded.total, passed=excluded.passed,
       failed=excluded.failed, broken=excluded.broken, skipped=excluded.skipped,
       visibility=excluded.visibility, uploader=excluded.uploader, report=excluded.report, updated_at=excluded.updated_at`,
  )
  const getRunStmt = db.prepare(`SELECT * FROM runs WHERE run_id = ?`)
  const delResultsStmt = db.prepare(`DELETE FROM results WHERE run_pk = ?`)
  const insResultStmt = db.prepare(
    `INSERT INTO results (run_pk, run_id, case_id, title, group_path, priority, status,
       started_at, duration_ms, attempts, failure_category, failure_reason,
       defect_short_id, defect_url, defect_tb_task_id, verification_method)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  const pkStmt = db.prepare(`SELECT pk FROM runs WHERE run_id = ?`)
  const getPackageStmt = db.prepare(
    `SELECT pk FROM packages WHERE name = ? AND version = ? AND build_time = ?`,
  )
  const upsertPackageStmt = db.prepare(
    `INSERT INTO packages (name, version, build_time, job_url, build_number, raw, uploaded_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(name, version, build_time) DO UPDATE SET
       job_url=excluded.job_url, build_number=excluded.build_number,
       raw=excluded.raw, uploaded_at=excluded.uploaded_at`,
  )

  const insertResults = (runPk: number, runId: string, results: E2eResultDoc[]): void => {
    delResultsStmt.run(runPk)
    for (const r of results) {
      const f = r.failure
      insResultStmt.run(
        runPk,
        runId,
        r.caseId,
        r.title,
        r.groupPath ? JSON.stringify(r.groupPath) : null,
        r.priority ?? null,
        r.status,
        r.startedAt ?? null,
        r.durationMs ?? null,
        r.attempts ?? null,
        f?.classification?.category ?? null,
        f?.reason ?? null,
        f?.defect?.shortId ?? null,
        f?.defect?.url ?? null,
        f?.defect?.tbTaskId ?? null,
        r.verification?.method ?? null,
      )
    }
  }

  return {
    upsertRun(doc, visibility, uploader) {
      const existing = getRunStmt.get(doc.runId) as Record<string, unknown> | undefined
      const vis: Visibility =
        visibility ?? (existing ? (existing['visibility'] as Visibility) : 'internal')
      // uploader 语义与 visibility 一致：显式传参覆盖（含显式 null 清空），缺省保留原值
      const uploaderJson =
        uploader === undefined ? undefined : uploader ? JSON.stringify(uploader) : null
      const c: RunUpsertCols = {
        runId: doc.runId,
        origin: doc.origin ?? 'testplan',
        title: doc.title ?? null,
        runnerKind: doc.runner.kind,
        runnerName: doc.runner.name ?? null,
        engine: doc.engine.type,
        testplanId: doc.testplan?.testplanId ?? null,
        testplanProjectId: doc.testplan?.projectId ?? null,
        envBaseUrl: doc.env?.baseUrl ?? null,
        gitBranch: doc.env?.gitBranch ?? null,
        gitCommit: doc.env?.gitCommit ?? null,
        commitUrl: doc.env?.commitUrl ?? null,
        startedAt: doc.startedAt,
        finishedAt: doc.finishedAt,
        durationMs: doc.durationMs,
        summary: doc.summary,
        visibility: vis,
        uploader:
          uploaderJson !== undefined
            ? uploaderJson
            : existing
              ? (existing['uploader'] as string | null)
              : null,
        report: JSON.stringify(doc),
      }
      upsertRunStmt.run(
        c.runId,
        c.origin,
        c.title,
        c.runnerKind,
        c.runnerName,
        c.engine,
        c.testplanId,
        c.testplanProjectId,
        c.envBaseUrl,
        c.gitBranch,
        c.gitCommit,
        c.commitUrl,
        c.startedAt,
        c.finishedAt,
        c.durationMs,
        c.summary.total,
        c.summary.passed,
        c.summary.failed,
        c.summary.broken,
        c.summary.skipped,
        c.visibility,
        c.uploader,
        c.report,
        existing ? String(existing['uploaded_at']) : new Date().toISOString(),
        existing ? new Date().toISOString() : null,
      )
      const pk = Number((pkStmt.get(doc.runId) as Record<string, unknown>)['pk'])
      db.exec('BEGIN')
      try {
        insertResults(pk, doc.runId, doc.results)
        db.exec('COMMIT')
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
      return { runId: doc.runId, created: !existing, results: doc.results.length }
    },

    getRun(runId) {
      const row = getRunStmt.get(runId) as Record<string, unknown> | undefined
      return row ? mapRun(row) : null
    },

    listRuns(opts = {}) {
      const where: string[] = []
      const params: (string | number)[] = []
      if (opts.origin) {
        where.push('origin = ?')
        params.push(opts.origin)
      }
      if (opts.visibility) {
        where.push('visibility = ?')
        params.push(opts.visibility)
      }
      const limit = opts.limit ?? 50
      const sql = `SELECT *, json_extract(report, '$.env.package.version') AS package_version,
         json_extract(report, '$.env.package.jobUrl') AS package_job_url,
         json_extract(report, '$.testplan.url') AS testplan_url
       FROM runs${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY started_at DESC LIMIT ${Number(limit)}`
      return (db.prepare(sql).all(...params) as Record<string, unknown>[]).map(mapRun)
    },

    listCaseRuns(caseId) {
      const rows = db
        .prepare(
          `SELECT r.case_id, r.status, r.duration_ms, r.attempts, r.failure_category, r.defect_short_id,
                  r.defect_url, r.defect_tb_task_id,
                  ru.run_id, ru.title AS run_title, ru.origin, ru.visibility, ru.started_at,
                  ru.env_base_url, ru.git_branch, ru.git_commit, ru.commit_url, ru.testplan_id,
                  ru.testplan_project_id, ru.uploader,
                  json_extract(ru.report, '$.testplan.name') AS testplan_name,
                  json_extract(ru.report, '$.testplan.url') AS testplan_url
           FROM results r JOIN runs ru ON ru.pk = r.run_pk
           WHERE r.case_id = ? ORDER BY ru.started_at DESC`,
        )
        .all(caseId) as Record<string, unknown>[]
      return rows.map((row) => ({
        runId: String(row['run_id']),
        runTitle: (row['run_title'] as string) ?? '',
        origin: (row['origin'] as string) ?? 'testplan',
        visibility: row['visibility'] as Visibility,
        startedAt: String(row['started_at']),
        caseId: String(row['case_id']),
        status: String(row['status']),
        durationMs: Number(row['duration_ms'] ?? 0),
        attempts: Number(row['attempts'] ?? 1),
        failureCategory: (row['failure_category'] as string) ?? '',
        defectShortId: (row['defect_short_id'] as string) ?? '',
        defectUrl:
          (row['defect_url'] as string) ||
          composeDefectUrl(defectUrlTemplate, {
            tbTaskId: (row['defect_tb_task_id'] as string) ?? undefined,
            shortId: (row['defect_short_id'] as string) ?? undefined,
          }),
        envBaseUrl: (row['env_base_url'] as string) ?? '',
        gitBranch: (row['git_branch'] as string) ?? '',
        gitCommit: (row['git_commit'] as string) ?? '',
        commitUrl: (row['commit_url'] as string) ?? '',
        testplanId: (row['testplan_id'] as string) ?? '',
        testplanName: (row['testplan_name'] as string) ?? '',
        testplanUrl:
          (row['testplan_url'] as string) ||
          buildTbPlanUrl(
            row['testplan_project_id'] as string | null,
            row['testplan_id'] as string | null,
          ),
        testcaseUrl: buildTbCaseUrl(
          row['testplan_project_id'] as string | null,
          row['testplan_id'] as string | null,
          row['case_id'] as string | null,
        ),
        uploader: parseUploader(row['uploader']),
      }))
    },

    listCases(visibility) {
      // 聚合（覆盖 run 数 / 失败执行数 / 最近执行）+ 最近一次执行的 run 上下文（窗口函数取每 case 最新行）
      const visFilter = visibility ? 'WHERE ru.visibility = ?' : ''
      const params = visibility ? [visibility] : []
      const rows = db
        .prepare(
          `WITH agg AS (
             SELECT r.case_id AS cid,
                    COUNT(DISTINCT ru.run_id) AS runs,
                    SUM(CASE WHEN r.status IN ('failed', 'broken') THEN 1 ELSE 0 END) AS failed_runs,
                    MAX(ru.started_at) AS last_at
             FROM results r JOIN runs ru ON ru.pk = r.run_pk ${visFilter}
             GROUP BY r.case_id
           ), ranked AS (
             SELECT r.case_id AS cid, r.title, r.status, r.duration_ms,
                    ru.run_id, ru.started_at, ru.origin, ru.env_base_url, ru.git_branch, ru.git_commit,
                    ru.commit_url, ru.testplan_id, ru.testplan_project_id, ru.uploader,
                    json_extract(ru.report, '$.testplan.name') AS plan_name,
                    json_extract(ru.report, '$.testplan.url') AS plan_url,
                    ROW_NUMBER() OVER (PARTITION BY r.case_id ORDER BY ru.started_at DESC, r.pk DESC) AS rn
             FROM results r JOIN runs ru ON ru.pk = r.run_pk ${visFilter}
           )
           SELECT a.cid AS case_id, a.runs, a.failed_runs, a.last_at,
                  k.title, k.status, k.duration_ms, k.run_id, k.origin, k.env_base_url,
                  k.git_branch, k.git_commit, k.commit_url, k.testplan_id, k.testplan_project_id,
                  k.plan_name, k.plan_url, k.uploader
           FROM agg a JOIN ranked k ON k.cid = a.cid AND k.rn = 1
           ORDER BY a.last_at DESC LIMIT 200`,
        )
        // visFilter 在 agg 与 ranked 两个 CTE 各出现一次：参数需绑定两份（node:sqlite 缺参不报错、静默空结果）
        .all(...params, ...params) as Record<string, unknown>[]
      return rows.map((row) => ({
        caseId: String(row['case_id']),
        title: (row['title'] as string) ?? '',
        runs: Number(row['runs']),
        failedRuns: Number(row['failed_runs'] ?? 0),
        lastStatus: String(row['status']),
        lastRunId: String(row['run_id']),
        lastStartedAt: String(row['last_at'] ?? row['started_at']),
        lastDurationMs: Number(row['duration_ms'] ?? 0),
        lastOrigin: (row['origin'] as string) ?? 'testplan',
        envBaseUrl: (row['env_base_url'] as string) ?? '',
        gitBranch: (row['git_branch'] as string) ?? '',
        gitCommit: (row['git_commit'] as string) ?? '',
        commitUrl: (row['commit_url'] as string) ?? '',
        testplanId: (row['testplan_id'] as string) ?? '',
        testplanName: (row['plan_name'] as string) ?? '',
        testplanUrl:
          (row['plan_url'] as string) ||
          buildTbPlanUrl(
            row['testplan_project_id'] as string | null,
            row['testplan_id'] as string | null,
          ),
        testcaseUrl: buildTbCaseUrl(
          row['testplan_project_id'] as string | null,
          row['testplan_id'] as string | null,
          row['case_id'] as string | null,
        ),
        uploader: parseUploader(row['uploader']),
      }))
    },

    flakyCases(visibility) {
      // 与 listCases 同款两段 CTE：agg 过滤 flaky 信号，ranked 取每用例最近执行的标题与计划 ID/链接
      const visFilter = visibility ? 'WHERE ru.visibility = ?' : ''
      const params = visibility ? [visibility] : []
      const rows = db
        .prepare(
          `WITH agg AS (
             SELECT r.case_id AS cid,
                    COUNT(*) AS runs,
                    SUM(r.status = 'failed') AS failed_runs,
                    COUNT(DISTINCT r.status) AS statuses
             FROM results r JOIN runs ru ON ru.pk = r.run_pk ${visFilter}
             GROUP BY r.case_id
             HAVING COUNT(DISTINCT r.status) > 1 OR MAX(r.attempts) > 1
           ), ranked AS (
             SELECT r.case_id AS cid, r.title, ru.testplan_id AS testplan_id,
                    ru.testplan_project_id AS testplan_project_id,
                    json_extract(ru.report, '$.testplan.url') AS plan_url,
                    ROW_NUMBER() OVER (PARTITION BY r.case_id ORDER BY ru.started_at DESC, r.pk DESC) AS rn
             FROM results r JOIN runs ru ON ru.pk = r.run_pk ${visFilter}
           )
           SELECT a.cid AS caseId, a.runs AS runs, a.failed_runs AS failedRuns, a.statuses AS statuses,
                  COALESCE(k.title, '') AS title, k.testplan_id, k.testplan_project_id, k.plan_url
           FROM agg a JOIN ranked k ON k.cid = a.cid AND k.rn = 1
           ORDER BY a.runs DESC LIMIT 50`,
        )
        // visFilter 在 agg 与 ranked 两个 CTE 各出现一次：参数需绑定两份（node:sqlite 缺参不报错、静默空结果）
        .all(...params, ...params) as Record<string, unknown>[]
      return rows.map((row) => ({
        caseId: String(row['caseId']),
        title: String(row['title'] ?? ''),
        testplanUrl:
          (row['plan_url'] as string) ||
          buildTbPlanUrl(
            row['testplan_project_id'] as string | null,
            row['testplan_id'] as string | null,
          ),
        testcaseUrl: buildTbCaseUrl(
          row['testplan_project_id'] as string | null,
          row['testplan_id'] as string | null,
          row['caseId'] as string | null,
        ),
        runs: Number(row['runs']),
        failedRuns: Number(row['failedRuns']),
        statuses: Number(row['statuses']),
      }))
    },

    failureCategories(visibility) {
      const visFilter = visibility ? 'AND ru.visibility = ?' : ''
      const params = visibility ? [visibility] : []
      const rows = db
        .prepare(
          `SELECT COALESCE(NULLIF(r.failure_category, ''), 'uncategorized') AS category, COUNT(*) AS count
           FROM results r JOIN runs ru ON ru.pk = r.run_pk
           WHERE r.status IN ('failed', 'broken') ${visFilter}
           GROUP BY category ORDER BY count DESC`,
        )
        .all(...params) as Record<string, unknown>[]
      return rows.map((row) => ({ category: String(row['category']), count: Number(row['count']) }))
    },

    getAttachmentMeta(runId, path) {
      const row = db
        .prepare(`SELECT * FROM attachments WHERE run_id = ? AND path = ?`)
        .get(runId, path) as Record<string, unknown> | undefined
      return row ? mapAttachment(row) : null
    },

    recordAttachment(runId, path, size, contentType) {
      db.prepare(
        `INSERT INTO attachments (run_id, path, size, content_type, uploaded_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(run_id, path) DO UPDATE SET size=excluded.size, content_type=excluded.content_type, uploaded_at=excluded.uploaded_at`,
      ).run(runId, path, size, contentType ?? null, new Date().toISOString())
    },

    listAttachments(runId) {
      const rows = db
        .prepare(`SELECT * FROM attachments WHERE run_id = ? ORDER BY path`)
        .all(runId) as Record<string, unknown>[]
      return rows.map(mapAttachment)
    },

    upsertPackage(doc) {
      const existing = getPackageStmt.get(doc.name, doc.version, doc.buildTime)
      const now = new Date().toISOString()
      const raw = JSON.stringify(doc)
      upsertPackageStmt.run(
        doc.name,
        doc.version,
        doc.buildTime,
        doc.jobUrl ?? null,
        doc.buildNumber ?? null,
        raw,
        now,
      )
      return { name: doc.name, version: doc.version, created: !existing }
    },

    listPackages(limit = 20) {
      const rows = db
        .prepare(`SELECT * FROM packages ORDER BY uploaded_at DESC LIMIT ${Number(limit)}`)
        .all() as Record<string, unknown>[]
      return rows.map((row) => ({
        name: String(row['name']),
        version: String(row['version']),
        buildTime: String(row['build_time']),
        jobUrl: (row['job_url'] as string) ?? '',
        buildNumber: (row['build_number'] as number) ?? null,
        raw: String(row['raw']),
        uploadedAt: String(row['uploaded_at']),
      }))
    },

    close() {
      db.close()
    },
  }
}

/** 附件落盘目录：<dataDir>/attachments/<runId>/<path>。 */
export const attachmentDir = (dataDir: string, runId: string): string =>
  join(dataDir, 'attachments', runId)
