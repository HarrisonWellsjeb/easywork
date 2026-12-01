import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { renderMergeableMail } from '../src/service/mailTemplate'

const baseInput = {
  mrTitle: '列级权限配置读写按钮新增 tooltip 提示',
  mrIid: 1012,
  projectPath: 'execution-platform/frontend/web-ui',
  sourceBranch: 'dev-5.9.2-LTNQ-20414',
  targetBranch: 'release-5.9.2',
  authorName: '鲍杰',
  authorUsername: 'jie.bao',
  mrUrl: 'http://yunqutech.gitlab.com/x/-/merge_requests/1012',
  tbIds: ['LTNQ-20414'],
}

test('主题格式：MR 待合并，急急急!!!', () => {
  const { subject } = renderMergeableMail(baseInput)
  assert.equal(subject, 'MR 待合并，急急急!!!')
})

test('HTML 包含 MR 标题、可合并标签、项目、分支、作者', () => {
  const { html } = renderMergeableMail(baseInput)
  assert.match(html, /列级权限配置读写按钮新增 tooltip 提示/)
  assert.match(html, /✓ 可合并/)
  assert.match(html, /execution-platform\/frontend\/web-ui/)
  assert.match(html, /dev-5\.9\.2-LTNQ-20414/)
  assert.match(html, /release-5\.9\.2/)
  assert.match(html, /鲍杰/)
  assert.match(html, /jie\.bao/)
})

test('HTML 包含 MR 链接按钮', () => {
  const { html } = renderMergeableMail(baseInput)
  assert.match(html, /href="http:\/\/yunqutech\.gitlab\.com\/x\/-\/merge_requests\/1012"/)
  assert.match(html, /前往合并/)
})

test('标题前缀 !iid 是可点击链接，格式 !iid: 标题', () => {
  const { html } = renderMergeableMail(baseInput)
  assert.match(
    html,
    /<a href="http:\/\/yunqutech\.gitlab\.com\/x\/-\/merge_requests\/1012"[^>]*>!1012<\/a>: 列级权限配置读写按钮新增 tooltip 提示/,
  )
})

test('tbIds 非空时显示任务链接', () => {
  const { html } = renderMergeableMail(baseInput)
  assert.match(html, /LTNQ-20414/)
  assert.match(html, /teambition\.com\/task\/LTNQ-20414/)
})

test('tbIds 为空时隐藏任务行', () => {
  const { html } = renderMergeableMail({ ...baseInput, tbIds: [] })
  assert.doesNotMatch(html, /任务/)
  assert.doesNotMatch(html, /teambition\.com/)
})

test('多个 tbIds 用顿号分隔', () => {
  const { html } = renderMergeableMail({ ...baseInput, tbIds: ['LTNQ-20414', 'LTNQ-20415'] })
  assert.match(html, /LTNQ-20414<\/a>、<a/)
  assert.match(html, /LTNQ-20415/)
})

test('mrIid 支持字符串', () => {
  const { subject } = renderMergeableMail({ ...baseInput, mrIid: '1012' })
  assert.equal(subject, 'MR 待合并，急急急!!!')
})

test('mrTitle 含 HTML 标签时被转义，防止注入', () => {
  const { html } = renderMergeableMail({
    ...baseInput,
    mrTitle: '</h2><script>alert(1)</script><h2>',
  })
  assert.match(html, /&lt;\/h2&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;&lt;h2&gt;/)
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/)
})

test('authorName 含特殊字符时被转义', () => {
  const { html } = renderMergeableMail({
    ...baseInput,
    authorName: '<img src=x onerror=alert(1)>',
  })
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/)
  assert.doesNotMatch(html, /<img src=x onerror=/)
})

test('mrUrl 非 http/https 协议时降级为 #', () => {
  const { html } = renderMergeableMail({
    ...baseInput,
    mrUrl: 'javascript:fetch("//evil")',
  })
  assert.match(html, /href="#"/)
  assert.doesNotMatch(html, /javascript:/)
})

import { renderUnresolvedMail } from '../src/service/mailTemplate'

const unresolvedInput = {
  mrTitle: '列级权限配置读写按钮新增 tooltip 提示',
  mrIid: 1018,
  projectPath: 'execution-platform/frontend/web-ui',
  sourceBranch: 'dev-5.9.2-LTNQ-20414',
  targetBranch: 'release-5.9.2',
  assigneeNames: '钟大灵（@ling.zhong）',
  unresolvedCount: 2,
  discussions: [
    { body: '这里有个 bug 建议修复', url: 'http://gitlab.example.com/mr/1018#note_1' },
    { body: '命名不规范', url: 'http://gitlab.example.com/mr/1018#note_2' },
  ],
  mrUrl: 'http://yunqutech.gitlab.com/x/-/merge_requests/1018',
  tbIds: ['LTNQ-20414'],
}

test('renderUnresolvedMail 主题格式', () => {
  const { subject } = renderUnresolvedMail(unresolvedInput)
  assert.equal(subject, '您的 MR 有未解决的 threads，请及时处理')
})

test('renderUnresolvedMail HTML 包含红色未解决标签 + 议题数', () => {
  const { html } = renderUnresolvedMail(unresolvedInput)
  assert.match(html, /⚠ 2 条未解决议题/)
  assert.match(html, /color:#dc2626/)
  assert.match(html, /background:#fef2f2/)
})

test('renderUnresolvedMail HTML 包含 !iid 链接 + 标题', () => {
  const { html } = renderUnresolvedMail(unresolvedInput)
  assert.match(
    html,
    /<a href="http:\/\/yunqutech\.gitlab\.com\/x\/-\/merge_requests\/1018"[^>]*>!1018<\/a>: 列级权限配置读写按钮新增 tooltip 提示/,
  )
})

test('renderUnresolvedMail HTML 包含评审人', () => {
  const { html } = renderUnresolvedMail(unresolvedInput)
  assert.match(html, /钟大灵（@ling\.zhong）/)
})

test('renderUnresolvedMail HTML 包含未解决议题列表', () => {
  const { html } = renderUnresolvedMail(unresolvedInput)
  assert.match(html, /未解决议题/)
  assert.match(html, /这里有个 bug 建议修复/)
  assert.match(html, /命名不规范/)
  assert.match(html, /note_1/)
  assert.match(html, /note_2/)
})

test('renderUnresolvedMail HTML 包含红色「前往处理」按钮', () => {
  const { html } = renderUnresolvedMail(unresolvedInput)
  assert.match(html, /前往处理/)
  assert.match(html, /background:#dc2626/)
})

test('renderUnresolvedMail tbIds 为空时隐藏任务行', () => {
  const { html } = renderUnresolvedMail({ ...unresolvedInput, tbIds: [] })
  assert.doesNotMatch(html, /任务/)
  assert.doesNotMatch(html, /teambition/)
})

test('renderUnresolvedMail discussions 为空时不显示议题列表区块', () => {
  const { html } = renderUnresolvedMail({ ...unresolvedInput, discussions: [], unresolvedCount: 0 })
  assert.doesNotMatch(html, /未解决议题：/)
})

test('renderUnresolvedMail mrTitle 含 HTML 被转义', () => {
  const { html } = renderUnresolvedMail({
    ...unresolvedInput,
    mrTitle: '<script>alert(1)</script>',
  })
  assert.match(html, /&lt;script&gt;/)
  assert.doesNotMatch(html, /<script>alert/)
})

test('renderUnresolvedMail 议题 body 超 100 字符被截断', () => {
  const longBody = 'A'.repeat(200)
  const { html } = renderUnresolvedMail({
    ...unresolvedInput,
    discussions: [{ body: longBody, url: 'http://x' }],
  })
  assert.match(html, new RegExp('A'.repeat(100)))
  assert.doesNotMatch(html, new RegExp('A'.repeat(101)))
})
