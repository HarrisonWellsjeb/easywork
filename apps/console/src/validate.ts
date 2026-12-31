/** REPORT_SCHEMA v1（skills/testplan/REPORT_SCHEMA.md）的 hub 侧类型与校验。 */
import type { Visibility } from './config'

export interface E2eResultDoc {
  caseId: string
  title: string
  groupPath?: string[]
  priority?: number
  status: 'passed' | 'failed' | 'broken' | 'skipped'
  startedAt?: string
  durationMs?: number
  attempts?: number
  failure?: {
    reason?: string
    classification?: { category?: string; reasoning?: string; citations?: string[] }
    defect?: { tbTaskId?: string; shortId?: string; url?: string }
  }
  verification?: { method?: string; notes?: string }
  /** 必要证据：agent/ci 执行且非 skipped 必填 path（人工执行免） */
  video?: { path?: string; startMs?: number }
  flowStatus?: { from?: string; to?: string }
  attachments?: Array<{
    name?: string
    path?: string
    type?: string
    /** 圈选标注（0~1 归一化坐标，结构见 REPORT_SCHEMA「截图标注」） */
    annotations?: E2eAnnotation[]
  }>
}

/** 截图圈选标注：坐标相对图片宽高归一化 0~1，渲染器按百分比叠框。 */
export interface E2eAnnotation {
  x: number
  y: number
  w: number
  h: number
  label?: string
  color?: string
}

export interface E2eReportDoc {
  version: 1
  runId: string
  origin?: 'testplan' | 'ad-hoc'
  title?: string
  runner: { kind: 'agent' | 'human' | 'ci'; name?: string }
  engine: { type: string; config?: unknown }
  env?: {
    baseUrl?: string
    gitBranch?: string
    gitCommit?: string
    commitUrl?: string
    os?: string
    extra?: unknown
    /** Jenkins 整包记录 + 环境核对结果（结构见 REPORT_SCHEMA env.package） */
    package?: {
      name?: string
      version?: string
      buildTime?: string
      jobUrl?: string
      buildNumber?: number
      packageUrl?: Record<string, unknown>
      md5?: Record<string, unknown>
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
  }
  startedAt: string
  finishedAt: string
  durationMs: number
  testplan?: { projectId?: string; testplanId?: string; name?: string; url?: string }
  summary: { total: number; passed: number; failed: number; broken: number; skipped: number }
  results: E2eResultDoc[]
  runErrors?: string[]
}

/** 整包登记记录（Jenkins 打包产物快照）：name/version/buildTime 必填，其余透传。 */
export interface PackageRecordDoc {
  name: string
  version: string
  buildTime: string
  jobUrl?: string
  buildNumber?: number
  packageUrl?: Record<string, unknown>
  md5?: Record<string, unknown>
  [key: string]: unknown
}

/**
 * 校验整包登记记录：name/version/buildTime 必填且为非空字符串，其余字段透传（registry 原样存 raw）。
 */
export const validatePackageRecord = (
  raw: unknown,
): { ok: true; doc: PackageRecordDoc } | { ok: false; errors: string[] } => {
  const errors: string[] = []
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, errors: ['记录必须是 JSON 对象'] }
  }
  const d = raw as Record<string, unknown>
  for (const k of ['name', 'version', 'buildTime']) {
    if (typeof d[k] !== 'string' || !(d[k] as string).trim()) errors.push(`${k} 必须是非空字符串`)
  }
  if (errors.length) return { ok: false, errors }
  return { ok: true, doc: d as PackageRecordDoc }
}

/** runId 同时用作附件目录名：只允许字母数字、下划线、连字符（无点——防 .. 目录穿越）。 */
export const RUN_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/

const RESULT_STATUS: Record<string, true> = {
  passed: true,
  failed: true,
  broken: true,
  skipped: true,
}
const RUNNER_KIND: Record<string, true> = { agent: true, human: true, ci: true }
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/

const isIso = (v: unknown): v is string =>
  typeof v === 'string' && ISO_RE.test(v) && Number.isFinite(Date.parse(v))

/**
 * 校验 report.json 是否满足 schema v1 核心契约。
 * 强制数据模型完整性（版本/主键/枚举/计数）与视频必要（agent/ci 执行且非 skipped 必带 video.path，
 * 人工执行免）；截图只留关键位置、失败截图圈选标注属约定密度，annotations 形状坏了才拒（坐标 0~1）。
 * 任何一条 result 坏则整份拒绝（不做部分接收，避免报告与账目不一致）。
 * @returns ok=false 时 errors 逐条说明原因
 */
export const validateE2eReport = (
  doc: unknown,
): { ok: true; errors: []; doc: E2eReportDoc } | { ok: false; errors: string[] } => {
  const errors: string[] = []
  if (typeof doc !== 'object' || doc === null)
    return { ok: false, errors: ['body 必须是 JSON 对象'] }
  const d = doc as Record<string, unknown>

  if (d['version'] !== 1) errors.push('version 必须是 1（schema v1）')
  if (typeof d['runId'] !== 'string' || !RUN_ID_RE.test(d['runId'])) {
    errors.push(`runId 必须匹配 ${RUN_ID_RE.source}（形如 20261228-143025-a1b2）`)
  }

  const runner = d['runner'] as Record<string, unknown> | undefined
  if (typeof runner !== 'object' || runner === null || !RUNNER_KIND[String(runner['kind'])]) {
    errors.push('runner.kind 必须是 agent | human | ci')
  }

  const engine = d['engine'] as Record<string, unknown> | undefined
  if (
    typeof engine !== 'object' ||
    engine === null ||
    typeof engine['type'] !== 'string' ||
    !engine['type']
  ) {
    errors.push('engine.type 必须是非空字符串')
  }

  if (!isIso(d['startedAt'])) errors.push('startedAt 必须是 ISO 8601 时间串')
  if (!isIso(d['finishedAt'])) errors.push('finishedAt 必须是 ISO 8601 时间串')
  if (typeof d['durationMs'] !== 'number' || !Number.isFinite(d['durationMs'])) {
    errors.push('durationMs 必须是数字')
  }

  const summary = d['summary'] as Record<string, unknown> | undefined
  const SUMMARY_KEYS = ['total', 'passed', 'failed', 'broken', 'skipped'] as const
  if (typeof summary !== 'object' || summary === null) {
    errors.push('summary 必须含 total/passed/failed/broken/skipped 五个计数')
  } else {
    for (const k of SUMMARY_KEYS) {
      if (typeof summary[k] !== 'number' || !Number.isInteger(summary[k])) {
        errors.push(`summary.${k} 必须是整数`)
      }
    }
  }

  if (d['origin'] !== undefined && d['origin'] !== 'testplan' && d['origin'] !== 'ad-hoc') {
    errors.push('origin 只能是 testplan | ad-hoc（缺省 = testplan）')
  }

  const results = d['results']
  if (!Array.isArray(results)) {
    errors.push('results 必须是数组')
  } else {
    results.forEach((r, i) => {
      const tag = `results[${i}]`
      if (typeof r !== 'object' || r === null) {
        errors.push(`${tag} 必须是对象`)
        return
      }
      const rr = r as Record<string, unknown>
      if (typeof rr['caseId'] !== 'string' || !rr['caseId']) errors.push(`${tag}.caseId 必填`)
      if (typeof rr['title'] !== 'string' || !rr['title']) errors.push(`${tag}.title 必填`)
      if (!RESULT_STATUS[String(rr['status'])]) {
        errors.push(`${tag}.status 必须是 passed | failed | broken | skipped`)
      }
      // 视频必要（REPORT_SCHEMA 设计原则）：agent/ci 执行的用例必须带视频；skipped 未执行免、人工执行免
      if (runner?.['kind'] !== 'human' && rr['status'] !== 'skipped') {
        const video = rr['video'] as Record<string, unknown> | undefined
        if (
          typeof video !== 'object' ||
          video === null ||
          typeof video['path'] !== 'string' ||
          !video['path']
        ) {
          errors.push(
            `${tag}.video.path 必填（视频为必要证据；整 run 共享一段录屏时各用例填同路径 + startMs；人工执行 runner.kind=human 免）`,
          )
        }
      }
      // 圈选标注形状（存在即校验：坐标坏了渲染必坏；密度仍由约定约束）
      const atts = rr['attachments']
      if (Array.isArray(atts)) {
        atts.forEach((a: unknown, j: number) => {
          const anns = (a as Record<string, unknown> | null)?.['annotations']
          if (anns === undefined) return
          if (!Array.isArray(anns)) {
            errors.push(`${tag}.attachments[${j}].annotations 必须是数组`)
            return
          }
          anns.forEach((b: unknown, k: number) => {
            const box = b as Record<string, unknown> | null
            const bad = ['x', 'y', 'w', 'h'].some(
              (key) =>
                typeof box?.[key] !== 'number' ||
                !Number.isFinite(box?.[key] as number) ||
                (box?.[key] as number) < 0 ||
                (box?.[key] as number) > 1,
            )
            if (bad) {
              errors.push(`${tag}.attachments[${j}].annotations[${k}] 的 x/y/w/h 必须是 0~1 数字`)
            }
          })
        })
      }
    })
  }

  if (errors.length > 0) return { ok: false, errors }
  // 核心契约已逐字段校验通过；嵌套字段（steps/attachments 等）按 schema 宽松透传
  return { ok: true, errors: [], doc: doc as E2eReportDoc }
}

/**
 * 解析 visibility 查询参数。
 * @returns undefined = 未传（保留现有值）；'invalid' = 传了非法值（调用方回 400）
 */
export const parseVisibility = (raw: unknown): Visibility | undefined | 'invalid' => {
  if (raw === undefined || raw === '') return undefined
  if (raw === 'internal' || raw === 'public') return raw
  return 'invalid'
}
