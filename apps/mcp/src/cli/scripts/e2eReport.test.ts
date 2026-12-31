/**
 * e2eReport 渲染器测试：schema v1（skills/testplan/REPORT_SCHEMA.md）→ 自包含 HTML。
 * 用临时 run 目录（report.json + attachments/）走真实文件路径。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { renderE2eReport, renderE2eReportHtml } from './e2eReport'

/** 1x1 红色 PNG。 */
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

function makeRunDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'e2e-report-'))
  mkdirSync(join(dir, 'attachments'))
  writeFileSync(join(dir, 'attachments', 'shot.png'), TINY_PNG)
  writeFileSync(join(dir, 'attachments', 'console.log'), 'POST /api/checkout → 500')
  writeFileSync(
    join(dir, 'report.json'),
    JSON.stringify({
      version: 1,
      runId: '20261228-143025-a1b2',
      title: '回归 e2e <注入&测试>',
      runner: { kind: 'agent', name: 'claude-code' },
      engine: { type: 'agent-browser' },
      env: { baseUrl: 'https://stg.example.com', gitBranch: 'main' },
      startedAt: '2026-12-28T14:30:25.000Z',
      finishedAt: '2026-12-28T14:32:37.000Z',
      durationMs: 132000,
      testplan: {
        projectId: '6a4dc311389ccdef3cc7baac',
        testplanId: '6b2ba50e05e01d4e9f1b42a4',
        name: '12月回归',
      },
      summary: { total: 2, passed: 1, failed: 1, broken: 0, skipped: 0 },
      results: [
        {
          caseId: '6b2ba5cf05e01d4e9f1b4372',
          title: '结账-优惠券',
          groupPath: ['交易', '结账'],
          priority: 0,
          status: 'passed',
          durationMs: 42000,
          steps: [
            {
              index: 1,
              desc: '进入结算页',
              expected: '显示优惠后价格',
              actual: '¥270.00',
              status: 'passed',
              evidence: ['attachments/shot.png'],
            },
          ],
          verification: { method: 'dom', notes: '断言 .total' },
          attachments: [{ name: '截图', path: 'attachments/shot.png', type: 'image/png' }],
        },
        {
          caseId: '6b2ba5cf05e01d4e9f1b4373',
          title: '结账-库存不足',
          status: 'failed',
          durationMs: 60000,
          steps: [
            {
              index: 1,
              actual: '无提示超卖',
              status: 'failed',
              evidence: ['attachments/shot.png'],
              videoOffsetMs: 18000,
            },
          ],
          failure: {
            reason: '库存校验缺失',
            classification: {
              category: 'bug',
              reasoning: '后端未校验',
              citations: ['attachments/console.log'],
            },
            defect: {
              tbTaskId: '67123',
              shortId: 'OYUZ-456',
              url: 'https://tb.example/task/67123',
            },
          },
          video: { path: 'attachments/replay.webm' },
          attachments: [
            {
              name: '超卖截图',
              path: 'attachments/shot.png',
              type: 'image/png',
              annotations: [{ x: 0.58, y: 0.32, w: 0.34, h: 0.1, label: '库存显示 -1' }],
            },
            { name: '录屏', path: 'attachments/replay.webm', type: 'video/webm' },
          ],
        },
      ],
      runErrors: [],
    }),
  )
  return dir
}

test('渲染 HTML：数据内嵌、附件一律相对路径（无 base64，AI 读文件上下文干净）', () => {
  const html = renderE2eReport(makeRunDir())
  assert.ok(html.startsWith('<!DOCTYPE html>'))
  assert.ok(html.includes('id="report-data"'))
  assert.ok(!/data:image/.test(html), '截图不得内联 base64')
  assert.ok(!/data:video/.test(html), '视频不得内联 base64')
  assert.ok(html.includes('attachments/shot.png'), '截图以相对路径引用')
  assert.ok(html.includes('attachments/replay.webm'), '视频以相对路径引用')
  // 标题转义进 <title>，payload 中 < 被转义防 </script> 逃逸
  assert.ok(html.includes('回归 e2e &lt;注入&amp;测试&gt;'))
  assert.ok(!html.includes('${'), '模板占位符残留')
  // payload 中 < 全部转义，防 </script> 提前闭合
  const payload =
    html.split('id="report-data" type="application/json">')[1]?.split('</script>')[0] ?? ''
  assert.ok(!payload.includes('<'), 'payload 未转义 <')
  assert.ok(html.includes('easywork e2e report'), 'footer 存在')
})

test('截图标注：annotations 渲染为叠框，lightbox 克隆含标注', () => {
  const html = renderE2eReport(makeRunDir())
  // 叠框由内嵌前端脚本按百分比绘制（静态 HTML 只有生成器接线 + payload 数据）
  assert.ok(html.includes('class="ann"'), '圈选框生成器接线存在')
  assert.ok(html.includes('Math.round(v * 10000) / 100'), '归一化 0~1 → 百分比取整')
  assert.ok(html.includes('库存显示 -1'), '标注 label 进 payload')
  assert.ok(html.includes('lb-shot'), 'lightbox 克隆 .shot（叠框随大图缩放）')
})

test('TB 跳转：用例深链打开 TB 内用例 Modal，无计划上下文退纯文本', () => {
  const html = renderE2eReport(makeRunDir())
  const caseUrl =
    'https://www.teambition.com/project/6a4dc311389ccdef3cc7baac/testplan/6b2ba50e05e01d4e9f1b42a4/group/all/testcase/6b2ba5cf05e01d4e9f1b4373'
  assert.ok(html.includes(caseUrl), 'caseId ObjectId → /group/all/testcase 深链')
  assert.ok(html.includes('在 Teambition 打开用例'), 'caseId 链 title')
  // 纯函数路径：无 testplan 时 CASE_URLS 全空，caseId 退纯文本
  const bare = renderE2eReportHtml({ runId: 'r1', summary: { total: 0 }, results: [] })
  assert.ok(bare.includes('const CASE_URLS = {}'))
})

test('renderE2eReportHtml：纯函数可脱离文件系统调用', () => {
  const html = renderE2eReportHtml({ runId: 'r1', summary: { total: 0 }, results: [] })
  assert.ok(html.includes('id="report-data"'), 'payload 嵌入')
  assert.ok(html.includes('"runId":"r1"'), 'doc 数据序列化进 HTML')
})

test('origin 序列化进 payload（ad-hoc 报告与回归流水数据源区分）', () => {
  const html = renderE2eReportHtml({
    runId: 'r2',
    origin: 'ad-hoc',
    summary: { total: 0 },
    results: [],
  })
  assert.ok(html.includes('"origin":"ad-hoc"'), 'payload 含 origin')
})

test('缺 report.json 报错带用法', () => {
  const dir = mkdtempSync(join(tmpdir(), 'e2e-empty-'))
  assert.throws(() => renderE2eReport(dir), /未找到/)
})

test('内嵌前端脚本语法合法（防模板手误：未定义标识符/TDZ 至少过语法层）', () => {
  const html = renderE2eReport(makeRunDir())
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
  assert.ok(scripts.length >= 1, '应有内嵌脚本')
  for (const s of scripts) assert.doesNotThrow(() => new Function(s), '内嵌脚本语法错误')
})
