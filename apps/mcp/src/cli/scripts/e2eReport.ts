#!/usr/bin/env node
/**
 * e2eReport — e2e 执行报告 HTML 渲染器（schema 见 skills/testplan/REPORT_SCHEMA.md）。
 *
 * 读 <runDir>/report.json，生成 <runDir>/report.html——附件相对路径引用、无 base64（AI 可直接读），
 * 打开需 attachments/ 在同目录；整个 run 目录即交付物，分享自行压缩。
 *
 * 用法：npx easywork-e2e-report <runDir> [outHtml]
 * stdout 只输出结果（HTML 路径），过程信息走 stderr（MCP 仓库 CLI 约定）。
 */
import { readFileSync, writeFileSync, existsSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveConsoleUrl, uploadRun } from './e2eUpload'
import {
  buildTbCaseUrl,
  buildTbPlanUrl,
  readUserTokenFile,
  resolveBrokerUrl,
} from '@easywork/shared'

interface StepResult {
  index?: number
  desc?: string
  expected?: string
  actual?: string
  status?: string
  evidence?: string[]
  videoOffsetMs?: number
}

/** 截图圈选标注（REPORT_SCHEMA「截图标注」）：坐标相对图片宽高归一化 0~1。 */
interface EvidenceAnnotation {
  x: number
  y: number
  w: number
  h: number
  label?: string
  color?: string
}

interface CaseResult {
  caseId: string
  title: string
  groupPath?: string[]
  priority?: number
  precondition?: string
  status: string
  startedAt?: string
  durationMs?: number
  attempts?: number
  steps?: StepResult[]
  verification?: { method?: string; notes?: string }
  failure?: {
    reason?: string
    classification?: { category?: string; reasoning?: string; citations?: string[] }
    defect?: { tbTaskId?: string; shortId?: string; url?: string }
  }
  video?: { path?: string; startMs?: number }
  flowStatus?: { from?: string; to?: string }
  attachments?: Array<{
    name?: string
    path?: string
    type?: string
    annotations?: EvidenceAnnotation[]
  }>
  labels?: string[]
}

interface ReportDoc {
  version?: number
  runId?: string
  origin?: string
  title?: string
  runner?: { kind?: string; name?: string }
  engine?: { type?: string }
  env?: Record<string, unknown>
  startedAt?: string
  finishedAt?: string
  durationMs?: number
  testplan?: { projectId?: string; testplanId?: string; name?: string; url?: string }
  summary?: Record<string, number>
  results?: CaseResult[]
  runErrors?: string[]
}

/**
 * 渲染 HTML（附件一律相对路径引用，本体无 base64——AI 直接读文件时上下文干净；
 * 打开需 attachments/ 在同目录，整个 run 目录即交付物）。
 */
export function renderE2eReportHtml(doc: ReportDoc): string {
  const payload = JSON.stringify(doc).replace(/</g, '\\u003c')
  // TB 跳转统一构造（packages/shared tbUrls）：agent 回填 url 优先，否则由 projectId+testplanId 推导；
  // 用例深链（打开 TB 内该用例 Modal）逐 result 构造，非 ObjectId caseId（ad-hoc slug）退计划页
  const planUrl =
    doc.testplan?.url || buildTbPlanUrl(doc.testplan?.projectId, doc.testplan?.testplanId)
  const caseUrls: Record<string, string> = {}
  for (const r of doc.results ?? []) {
    const u =
      buildTbCaseUrl(doc.testplan?.projectId, doc.testplan?.testplanId, r.caseId) || planUrl || ''
    if (r.caseId) caseUrls[r.caseId] = u
  }
  const planUrlJson = JSON.stringify(planUrl).replace(/</g, '\\u003c')
  const caseUrlsJson = JSON.stringify(caseUrls).replace(/</g, '\\u003c')
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(doc.title || doc.runId || 'e2e report')}</title>
<style>
:root { color-scheme: light dark; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  font-size: 14px; line-height: 1.6;
  background: var(--bg); color: var(--fg);
  -webkit-font-smoothing: antialiased;
}
:root[data-theme='light'], :root:not([data-theme='dark']) {
  --bg: #ffffff; --bg-subtle: #f7f7f9; --bg-hover: #f4f4f6;
  --fg: #1a1a24; --fg-subtle: #6b6f76; --fg-faint: #989ca3;
  --border: #e8e8ec; --border-subtle: #f0f0f3;
  --accent: #5e6ad2; --accent-weak: rgba(94,106,210,.09);
  --passed: #1f9157; --passed-bg: rgba(55,178,108,.13);
  --failed: #d64545; --failed-bg: rgba(235,87,87,.12);
  --broken: #c46a10; --broken-bg: rgba(242,153,74,.15);
  --skipped: #8a8f98; --skipped-bg: rgba(138,143,152,.14);
  --shadow: 0 1px 2px rgba(16,17,23,.04), 0 4px 12px rgba(16,17,23,.05);
}
:root[data-theme='dark'] {
  --bg: #1b1b1f; --bg-subtle: #232328; --bg-hover: #26262b;
  --fg: #f7f8f8; --fg-subtle: #9a9ca5; --fg-faint: #6f7278;
  --border: #2c2c31; --border-subtle: #242429;
  --accent: #8490f0; --accent-weak: rgba(100,112,220,.16);
  --passed: #4cc38a; --passed-bg: rgba(76,195,138,.14);
  --failed: #f97066; --failed-bg: rgba(249,112,102,.13);
  --broken: #fdb27a; --broken-bg: rgba(253,178,122,.14);
  --skipped: #9a9ca5; --skipped-bg: rgba(154,156,165,.15);
  --shadow: 0 1px 2px rgba(0,0,0,.25), 0 4px 12px rgba(0,0,0,.2);
}
.wrap { max-width: 880px; margin: 0 auto; padding: 48px 28px 96px; }
h1 { font-size: 30px; font-weight: 650; letter-spacing: -.02em; margin: 0 0 6px; }
.sub { color: var(--fg-subtle); font-size: 13px; margin-bottom: 26px; }
.sub .sep { margin: 0 8px; color: var(--border); }
.meta { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 1px; background: var(--border); border: 1px solid var(--border); border-radius: 8px; overflow: hidden; margin-bottom: 28px; }
.meta > div { background: var(--bg); padding: 9px 14px; }
.meta .k { font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: var(--fg-faint); }
.meta .v { font-size: 13px; font-weight: 500; word-break: break-all; }
.bar { display: flex; height: 6px; border-radius: 3px; overflow: hidden; background: var(--border-subtle); margin: 14px 0 8px; }
.bar > i { display: block; height: 100%; }
.counts { display: flex; gap: 18px; flex-wrap: wrap; font-size: 13px; color: var(--fg-subtle); margin-bottom: 24px; }
.counts b { font-weight: 600; color: var(--fg); }
.toolbar { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; gap: 10px; padding: 10px 0; margin-bottom: 14px; background: color-mix(in srgb, var(--bg) 88%, transparent); backdrop-filter: blur(8px); border-bottom: 1px solid var(--border-subtle); }
.tabs { display: flex; gap: 2px; background: var(--bg-subtle); border: 1px solid var(--border-subtle); border-radius: 7px; padding: 2px; }
.tabs button { border: 0; background: transparent; color: var(--fg-subtle); font: inherit; font-size: 12.5px; padding: 3px 11px; border-radius: 5px; cursor: pointer; }
.tabs button.on { background: var(--bg); color: var(--fg); font-weight: 550; box-shadow: var(--shadow); }
.search { flex: 1; min-width: 120px; display: flex; align-items: center; gap: 6px; background: var(--bg-subtle); border: 1px solid var(--border-subtle); border-radius: 7px; padding: 4px 10px; }
.search input { border: 0; outline: 0; background: transparent; color: var(--fg); font: inherit; font-size: 12.5px; width: 100%; }
.search svg { flex: none; opacity: .5; }
.icon-btn { border: 1px solid var(--border); background: var(--bg); color: var(--fg-subtle); border-radius: 7px; width: 28px; height: 28px; cursor: pointer; font-size: 13px; line-height: 1; display: inline-flex; align-items: center; justify-content: center; }
.icon-btn:hover { background: var(--bg-hover); color: var(--fg); }
.case { border: 1px solid var(--border); border-radius: 8px; margin-bottom: 10px; background: var(--bg); overflow: hidden; }
.case > summary { display: flex; align-items: center; gap: 10px; padding: 11px 14px; cursor: pointer; list-style: none; user-select: none; }
.case > summary::-webkit-details-marker { display: none; }
.case > summary:hover { background: var(--bg-hover); }
.chev { flex: none; color: var(--fg-faint); transition: transform .15s; }
.case[open] > summary .chev { transform: rotate(90deg); }
.case-title { font-weight: 550; font-size: 13.5px; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.case-path { color: var(--fg-faint); font-size: 12px; }
.badge { flex: none; display: inline-flex; align-items: center; gap: 5px; border-radius: 999px; padding: 1.5px 9px; font-size: 11.5px; font-weight: 550; letter-spacing: .01em; }
.badge.passed { color: var(--passed); background: var(--passed-bg); }
.badge.failed { color: var(--failed); background: var(--failed-bg); }
.badge.broken { color: var(--broken); background: var(--broken-bg); }
.badge.skipped, .badge.blocked { color: var(--skipped); background: var(--skipped-bg); }
.badge.cat { color: var(--accent); background: var(--accent-weak); }
.prio { flex: none; font-size: 11px; font-weight: 600; color: var(--fg-faint); border: 1px solid var(--border); border-radius: 4px; padding: 0 4px; }
.muted { color: var(--fg-subtle); font-size: 12px; }
.faint { color: var(--fg-faint); font-size: 12px; }
.defect-link { color: var(--accent); text-decoration: none; font-size: 12.5px; font-weight: 550; }
.defect-link:hover { text-decoration: underline; }
.case-body { border-top: 1px solid var(--border-subtle); padding: 14px 16px 16px; }
.block { margin-bottom: 14px; }
.block .label { font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: var(--fg-faint); margin-bottom: 5px; }
.callout { border: 1px solid var(--border); border-left: 3px solid var(--accent); background: var(--bg-subtle); border-radius: 6px; padding: 9px 13px; font-size: 13px; }
.callout.fail { border-left-color: var(--failed); }
.callout .why { color: var(--fg-subtle); margin-top: 4px; font-size: 12.5px; }
table.steps { width: 100%; border-collapse: collapse; font-size: 13px; }
table.steps th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: var(--fg-faint); font-weight: 550; padding: 6px 10px; border-bottom: 1px solid var(--border); }
table.steps td { padding: 8px 10px; border-bottom: 1px solid var(--border-subtle); vertical-align: top; }
table.steps tr:last-child td { border-bottom: 0; }
.step-idx { color: var(--fg-faint); font-variant-numeric: tabular-nums; }
.evi-thumbs { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 4px; }
.evi-thumbs img { height: 54px; border-radius: 4px; border: 1px solid var(--border); cursor: zoom-in; object-fit: cover; }
.shot { position: relative; display: inline-block; }
.shot img { display: block; }
.ann { position: absolute; border: 2px solid var(--failed); border-radius: 4px; pointer-events: none; }
.ann b { position: absolute; top: 0; left: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: var(--failed); color: #fff; font-style: normal; font-size: 10px; font-weight: 550; line-height: 1.5; padding: 0 4px; border-radius: 3px 0 4px 0; }
#lightbox .lb-shot { position: relative; display: inline-flex; max-width: 100%; max-height: 100%; }
.jump-video { border: 0; background: var(--accent-weak); color: var(--accent); font: inherit; font-size: 11px; font-weight: 550; border-radius: 5px; padding: 1px 8px; cursor: pointer; margin-top: 4px; }
.jump-video:hover { filter: brightness(.96); }
video.e2e { width: 100%; max-height: 420px; border-radius: 6px; border: 1px solid var(--border); background: #000; margin-top: 6px; }
.att-row { display: flex; gap: 8px; flex-wrap: wrap; }
.att { font-size: 12px; color: var(--fg-subtle); border: 1px solid var(--border); border-radius: 6px; padding: 3px 10px; text-decoration: none; background: var(--bg); }
.att:hover { background: var(--bg-hover); color: var(--fg); }
.kv { display: flex; gap: 8px; font-size: 13px; }
.kv .k { color: var(--fg-faint); min-width: 76px; }
#lightbox { position: fixed; inset: 0; z-index: 100; background: rgba(10,10,14,.82); display: none; align-items: center; justify-content: center; cursor: zoom-out; padding: 32px; }
#lightbox.on { display: flex; }
#lightbox img { max-width: 100%; max-height: 100%; border-radius: 6px; }
.run-errors { border: 1px solid var(--failed-bg); background: var(--failed-bg); border-radius: 8px; padding: 10px 14px; margin-bottom: 18px; font-size: 13px; color: var(--failed); }
.empty { text-align: center; color: var(--fg-faint); padding: 48px 0; font-size: 13px; }
footer { margin-top: 40px; color: var(--fg-faint); font-size: 12px; }
@media (max-width: 640px) { .wrap { padding: 28px 16px 64px; } h1 { font-size: 24px; } }
</style>
</head>
<body>
<div class="wrap">
  <div id="app"></div>
  <footer id="foot"></footer>
</div>
<div id="lightbox"><span class="lb-shot"></span></div>
<script id="report-data" type="application/json">${payload}</script>
<script>
'use strict'
const doc = JSON.parse(document.getElementById('report-data').textContent)
// TB 链接（服务端由 buildTbPlanUrl/buildTbCaseUrl 构造注入；空串 = 无计划上下文，跳转退纯文本）
const PLAN_URL = ${planUrlJson}
const CASE_URLS = ${caseUrlsJson}
const STATUS_LABEL = { passed: '通过', failed: '失败', broken: '故障', skipped: '跳过', blocked: '受阻' }
const CAT_LABEL = { bug: '产品缺陷', environment: '环境问题', flaky: '偶发不稳定', 'test-error': '用例/执行错误', 'product-change': '需求变更' }
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fmtMs = (ms) => ms == null ? '' : ms < 1000 ? ms + 'ms' : (ms / 1000).toFixed(1) + 's'
const fmtDate = (iso) => iso ? iso.replace('T', ' ').replace(/\\.\\d+Z$/, ' UTC') : ''

let state = { tab: 'all', q: '' }

function statusBadge(st) {
  return '<span class="badge ' + esc(st) + '">' + (STATUS_LABEL[st] || esc(st)) + '</span>'
}
function caseSummaryLine(c) {
  const parts = []
  if (c.durationMs != null) parts.push('耗时 ' + esc(fmtMs(c.durationMs)))
  if (c.attempts > 1) parts.push('尝试 ' + c.attempts + ' 次')
  if (c.flowStatus && c.flowStatus.to) parts.push('TB → ' + esc(c.flowStatus.to))
  return parts.join(' · ')
}

function renderSteps(c) {
  const steps = c.steps || []
  if (!steps.length) return ''
  // 圈选标注：attachments 按 path 索引，步骤 evidence 引用同一张图时叠加渲染
  const annByPath = {}
  ;(c.attachments || []).forEach((a) => {
    if (a && a.path && Array.isArray(a.annotations) && a.annotations.length) annByPath[a.path] = a.annotations.filter((b) =>
      ['x', 'y', 'w', 'h'].every((k) => typeof b[k] === 'number' && isFinite(b[k])))
  })
  const shot = (src) => {
    const pct = (v) => Math.round(v * 10000) / 100
    const boxes = (annByPath[src] || []).map((a) => {
      const style = 'left:' + pct(a.x) + '%;top:' + pct(a.y) + '%;width:' + pct(a.w) + '%;height:' + pct(a.h) + '%' + (a.color ? ';border-color:' + esc(a.color) : '')
      const label = a.label ? '<b' + (a.color ? ' style="background:' + esc(a.color) + '"' : '') + '>' + esc(a.label) + '</b>' : ''
      return '<i class="ann" style="' + style + '">' + label + '</i>'
    })
    return '<span class="shot"><img src="' + esc(src) + '" alt="' + esc(src) + '" loading="lazy">' + boxes.join('') + '</span>'
  }
  const rows = steps.map((s) => {
    const evi = (s.evidence || []).map((e) =>
      /\\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(e) ? shot(e) : '').join('')
    const jump = (s.videoOffsetMs != null && c.video && c.video.path)
      ? '<button class="jump-video" data-case="' + esc(c.caseId) + '" data-offset="' + s.videoOffsetMs + '">▶ ' + (s.videoOffsetMs / 1000).toFixed(1) + 's 定位</button>' : ''
    return '<tr><td class="step-idx">' + (s.index ?? '') + '</td>' +
      '<td><div>' + esc(s.desc || '') + '</div>' + (evi ? '<div class="evi-thumbs">' + evi + '</div>' : '') + jump + '</td>' +
      '<td>' + esc(s.expected || '') + '</td>' +
      '<td>' + esc(s.actual || '') + '</td>' +
      '<td>' + statusBadge(s.status || 'passed') + '</td></tr>'
  }).join('')
  return '<div class="block"><div class="label">步骤</div><table class="steps"><thead><tr><th>#</th><th>操作 / 证据</th><th>预期</th><th>实际</th><th>状态</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
}

function renderFailure(c) {
  const f = c.failure
  if (!f) return ''
  const cat = f.classification && f.classification.category
  const defect = f.defect
    ? (f.defect.url ? '<a class="defect-link" href="' + esc(f.defect.url) + '" target="_blank" rel="noopener">' + esc(f.defect.shortId || f.defect.tbTaskId || '缺陷') + ' ↗</a>' : esc(f.defect.shortId || ''))
    : ''
  const cites = (f.classification && f.classification.citations || []).map((x) => esc(x)).join(' · ')
  return '<div class="block"><div class="label">失败与归因</div><div class="callout fail">' +
    '<div>' + esc(f.reason || '') + '</div>' +
    (cat ? '<div class="why"><span class="badge cat">' + esc(CAT_LABEL[cat] || cat) + '</span> ' + esc(f.classification.reasoning || '') + (cites ? '<div class="faint">引用：' + cites + '</div>' : '') + '</div>' : '') +
    (defect ? '<div style="margin-top:6px">' + defect + '</div>' : '') +
    '</div></div>'
}

function renderCase(c) {
  const bits = []
  const summary = caseSummaryLine(c)
  if (summary) bits.push(esc(summary))
  const caseUrl = CASE_URLS[c.caseId] || PLAN_URL
  bits.push(caseUrl
    ? '<a class="defect-link" href="' + esc(caseUrl) + '" target="_blank" rel="noopener" title="在 Teambition 打开用例">' + esc(c.caseId) + '</a>'
    : esc(c.caseId))
  const metaBits = bits.join(' · ')
  const verif = c.verification
    ? '<div class="kv"><span class="k">判定依据</span><span><span class="badge cat">' + esc(c.verification.method || '') + '</span> ' + esc(c.verification.notes || '') + '</span></div>' : ''
  const video = c.video && c.video.path
    ? '<div class="block"><div class="label">录屏</div><video class="e2e" id="video-' + esc(c.caseId) + '" controls preload="metadata" src="' + esc(c.video.path) + '"></video>' +
      (c.video.startMs ? '<div class="faint">本用例起点 ' + (c.video.startMs / 1000).toFixed(1) + 's（共享录屏）</div>' : '') + '</div>' : ''
  const atts = (c.attachments || []).length
    ? '<div class="block"><div class="label">附件</div><div class="att-row">' + c.attachments.map((a) =>
        '<a class="att" href="' + esc(a.path) + '" download="' + esc((a.path || '').split('/').pop()) + '">📄 ' + esc(a.name || (a.path || '').split('/').pop()) + '</a>').join('') + '</div></div>' : ''
  const labels = (c.labels || []).length ? ' <span class="faint">' + c.labels.map(esc).join(' · ') + '</span>' : ''
  return '<details class="case" data-status="' + esc(c.status) + '">' +
    '<summary><span class="chev">▶</span>' + statusBadge(c.status) +
    (c.priority != null ? '<span class="prio">P' + esc(c.priority) + '</span>' : '') +
    '<span class="case-title">' + esc(c.title) + '</span>' +
    '<span class="case-path">' + esc((c.groupPath || []).join('/')) + '</span></summary>' +
    '<div class="case-body">' +
    '<div class="faint" style="margin-bottom:10px">' + metaBits + labels + '</div>' +
    (c.precondition ? '<div class="kv"><span class="k">前置条件</span><span>' + esc(c.precondition) + '</span></div>' : '') +
    renderFailure(c) + renderSteps(c) +
    (verif ? '<div class="block">' + verif + '</div>' : '') +
    video + atts +
    '</div></details>'
}

function render() {
  const s = doc.summary || {}
  const results = doc.results || []
  const total = s.total ?? results.length
  const pct = (n) => total ? Math.round((n / total) * 1000) / 10 : 0
  const seg = (st) => '<i style="width:' + pct(s[st] || 0) + '%" class="' + st + '-seg"></i>'
  const barColors = { passed: 'var(--passed)', failed: 'var(--failed)', broken: 'var(--broken)', skipped: 'var(--skipped)' }
  const tabs = [['all', '全部 ' + total], ['passed', '通过 ' + (s.passed || 0)], ['failed', '失败 ' + (s.failed || 0)], ['broken', '故障 ' + (s.broken || 0)], ['skipped', '跳过 ' + (s.skipped || 0)]]
    .map(([k, label]) => '<button data-tab="' + k + '"' + (state.tab === k ? ' class="on"' : '') + '>' + label + '</button>').join('')
  const q = state.q.trim().toLowerCase()
  const shown = results.filter((c) => {
    if (state.tab !== 'all' && c.status !== state.tab) return false
    if (q && !((c.title || '').toLowerCase().includes(q) || (c.caseId || '').toLowerCase().includes(q) || (c.groupPath || []).join('/').toLowerCase().includes(q))) return false
    return true
  })
  const env = doc.env || {}
  const envBits = ['baseUrl', 'gitBranch', 'gitCommit', 'os'].filter((k) => env[k]).map((k) => '<div><div class="k">' + ({ baseUrl: '环境', gitBranch: '分支', gitCommit: 'Commit', os: 'OS' }[k]) + '</div><div class="v">' + esc(String(env[k]).slice(0, 12) === String(env[k]) ? env[k] : String(env[k]).slice(0, 12)) + (String(env[k]).length > 12 ? '…' : '') + '</div></div>').join('')
  const meta = [
    doc.runId ? '<div><div class="k">Run ID</div><div class="v">' + esc(doc.runId) + '</div></div>' : '',
    doc.origin === 'ad-hoc' ? '<div><div class="k">来源</div><div class="v">ad-hoc 验证</div></div>' : '',
    doc.engine && doc.engine.type ? '<div><div class="k">引擎</div><div class="v">' + esc(doc.engine.type) + '</div></div>' : '',
    doc.runner ? '<div><div class="k">执行者</div><div class="v">' + esc([doc.runner.kind, doc.runner.name].filter(Boolean).join(' / ')) + '</div></div>' : '',
    doc.testplan ? '<div><div class="k">测试计划</div><div class="v">' + (() => {
      const label = [doc.testplan.projectId, doc.testplan.name].filter(Boolean).join(' · ')
      return PLAN_URL
        ? '<a class="defect-link" href="' + esc(PLAN_URL) + '" target="_blank" rel="noopener">' + esc(label) + '</a>'
        : esc(label)
    })() + '</div></div>' : '',
    doc.startedAt ? '<div><div class="k">开始</div><div class="v">' + esc(fmtDate(doc.startedAt)) + '</div></div>' : '',
    doc.durationMs != null ? '<div><div class="k">总耗时</div><div class="v">' + esc(fmtMs(doc.durationMs)) + '</div></div>' : '',
    envBits,
  ].join('')
  const counts = ['passed', 'failed', 'broken', 'skipped'].map((st) =>
    '<span><b>' + (s[st] || 0) + '</b> ' + STATUS_LABEL[st] + '</span>').join('')
  document.getElementById('app').innerHTML =
    '<h1>' + esc(doc.title || 'e2e 执行报告') + '</h1>' +
    '<div class="sub">' + esc(doc.testplan && doc.testplan.name ? doc.testplan.name + ' · ' : '') + esc(fmtDate(doc.startedAt)) + (doc.finishedAt ? '<span class="sep">→</span>' + esc(fmtDate(doc.finishedAt)) : '') + '</div>' +
    '<div class="meta">' + meta + '</div>' +
    ((doc.runErrors || []).length ? '<div class="run-errors">run 级故障（不占用例计数）：' + doc.runErrors.map(esc).join('；') + '</div>' : '') +
    '<div class="bar">' + Object.entries(barColors).map(([st, color]) => '<i style="width:' + pct(s[st] || 0) + '%;background:' + color + '"></i>').join('') + '</div>' +
    '<div class="counts">' + counts + '<span><b>' + pct(s.passed || 0) + '%</b> 通过率</span></div>' +
    '<div class="toolbar"><div class="tabs">' + tabs + '</div>' +
    '<div class="search"><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></svg><input id="q" placeholder="搜索用例 / caseId / 模块" value="' + esc(state.q) + '"></div>' +
    '<button class="icon-btn" id="theme" title="切换主题">◐</button></div>' +
    (shown.length ? shown.map(renderCase).join('') : '<div class="empty">无匹配用例</div>')
  document.getElementById('foot').textContent =
    'easywork e2e report · schema v' + (doc.version || 1) + ' · ' + (doc.results || []).length + ' results'
  document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => { state.tab = b.dataset.tab; render() })
  const qEl = document.getElementById('q')
  if (qEl) { qEl.oninput = () => { state.q = qEl.value; render(); const nq = document.getElementById('q'); if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length) } } }
  // lightbox 整体克隆 .shot（含标注叠框），百分比定位随大图缩放不失配
  document.querySelectorAll('.evi-thumbs .shot').forEach((shotEl) => {
    const img = shotEl.querySelector('img')
    if (!img) return
    img.onclick = () => {
      const lb = document.getElementById('lightbox')
      lb.querySelector('.lb-shot').innerHTML = shotEl.innerHTML
      lb.classList.add('on')
    }
  })
  document.getElementById('lightbox').onclick = () => document.getElementById('lightbox').classList.remove('on')
  document.querySelectorAll('.jump-video').forEach((btn) => btn.onclick = () => {
    const caseEl = btn.closest('.case')
    if (caseEl) caseEl.open = true
    const v = document.getElementById('video-' + btn.dataset.case)
    if (!v) return
    const c = (doc.results || []).find((r) => r.caseId === btn.dataset.case)
    const start = (c && c.video && c.video.startMs) || 0
    v.currentTime = (start + Number(btn.dataset.offset)) / 1000
    v.scrollIntoView({ behavior: 'smooth', block: 'center' })
    v.play().catch(() => {})
  })
}

// 主题：记忆 + 缺省跟随系统；委托到 document（#theme 由 render() 生成，重绘不丢绑定）
const root = document.documentElement
root.dataset.theme = localStorage.getItem('e2e-report-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
document.addEventListener('click', (e) => {
  if (e.target && e.target.id === 'theme') {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
    localStorage.setItem('e2e-report-theme', root.dataset.theme)
  }
})
render()
</script>
</body>
</html>`
}

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  )
}

/** 读 run 目录 → 渲染 HTML 字符串。 */
export function renderE2eReport(runDir: string): string {
  const reportPath = resolve(runDir, 'report.json')
  if (!existsSync(reportPath))
    throw new Error(`未找到 ${reportPath}（用法：easywork-e2e-report <runDir> [outHtml]）`)
  const doc = JSON.parse(readFileSync(reportPath, 'utf8')) as ReportDoc
  return renderE2eReportHtml(doc)
}

/** 仅作为可执行入口运行时执行 CLI（npx / bin / tsx 直跑），被 import（测试/域工具）时静默。 */
const isEntry = ((): boolean => {
  if (!process.argv[1]) return false
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
})()

if (isEntry) {
  const argv = process.argv.slice(2)
  if (argv[0] === 'upload') {
    // upload 子命令：run 证据链 → easywork 管理台（apps/console）
    const runDirArg = argv[1]
    const visRaw = argv.find((a) => a.startsWith('--visibility='))?.split('=')[1]
    const visibility = visRaw === 'public' || visRaw === 'internal' ? visRaw : undefined
    if (!runDirArg) {
      console.error('用法：easywork-e2e-report upload <runDir> [--visibility=internal|public]')
      process.exit(1)
    }
    const broker = resolveBrokerUrl()
    if (!broker) {
      console.error(
        '未获取到 broker 地址：设 EASYWORK_BROKER_URL（或 dingtalk_login 一次写入登录态）——管理台与 broker 同机，端口固定 3100',
      )
      process.exit(1)
    }
    const baseUrl = process.env.EASYWORK_CONSOLE_URL ?? resolveConsoleUrl(broker)
    console.error(`>> 上报 ${resolve(runDirArg)} → ${baseUrl}`)
    const dingtalk = (readUserTokenFile() ?? {})['dingtalk'] as
      { accessToken?: unknown } | undefined
    const uploaderToken =
      typeof dingtalk?.['accessToken'] === 'string' && dingtalk['accessToken']
        ? dingtalk['accessToken']
        : undefined
    if (uploaderToken) console.error('>> 附上报人钉钉身份（登录态）')
    const result = await uploadRun(resolve(runDirArg), {
      baseUrl,
      visibility,
      uploaderToken,
    })
    console.log(JSON.stringify(result)) // stdout 只输出结果，交付脚本消费
  } else {
    const [runDirArg, outArg] = argv
    if (!runDirArg) {
      console.error(
        '用法：easywork-e2e-report <runDir> [outHtml]（runDir 含 report.json，默认输出 <runDir>/report.html）\n' +
          '      easywork-e2e-report upload <runDir> [--visibility=internal|public]（上报到 easywork 管理台）',
      )
      process.exit(1)
    }
    const outPath = outArg ? resolve(outArg) : join(resolve(runDirArg), 'report.html')
    writeFileSync(outPath, renderE2eReport(runDirArg))
    console.log(outPath) // stdout 只输出结果路径，交付脚本消费
  }
}
