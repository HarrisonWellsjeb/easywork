const escapeHtml = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

/**
 * 安全 URL：仅放行 http/https，否则降级为 '#'，并转义属性值字符。
 * 防御性编码，不依赖上游 GitLab payload 一定规范。
 */
const safeUrl = (s: string): string => (/^https?:\/\//i.test(s) ? escapeHtml(s) : '#')

export interface MergeableMailInput {
  mrTitle: string
  mrIid: number | string
  projectPath: string
  sourceBranch: string
  targetBranch: string
  authorName: string
  authorUsername: string
  mrUrl: string
  tbIds: string[]
}

/**
 * 渲染「MR 可合并通知」邮件主题与 HTML 正文。
 * @param input MR 必要字段
 * @returns { subject, html }
 */
export const renderMergeableMail = (
  input: MergeableMailInput,
): { subject: string; html: string } => {
  const subject = `MR 待合并，急急急!!!`

  const taskRow =
    input.tbIds.length > 0
      ? `<tr>
      <td style="padding:6px 0;color:#6b7280;vertical-align:top;">任务</td>
      <td style="padding:6px 0;">${input.tbIds
        .map(
          (id) =>
            `<a href="https://www.teambition.com/task/${id}" style="color:#0969da;text-decoration:none;">${escapeHtml(id)}</a>`,
        )
        .join('、')}</td>
    </tr>`
      : ''

  const html = `
<div style="font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;color:#1f2329;max-width:680px;margin:0 auto;padding:24px;">
  <h2 style="margin:0 0 8px;font-size:18px;font-weight:600;"><a href="${safeUrl(input.mrUrl)}" style="color:#0969da !important;text-decoration:none !important;">!${input.mrIid}</a>: ${escapeHtml(input.mrTitle)}</h2>
  <div style="display:inline-block;padding:2px 10px;border-radius:4px;background:#e7f6ed;color:#1a7f37;font-size:12px;font-weight:500;margin-bottom:16px;">✓ 可合并</div>

  <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px;">
    <tr>
      <td style="padding:6px 0;color:#6b7280;width:90px;vertical-align:top;">项目</td>
      <td style="padding:6px 0;">${escapeHtml(input.projectPath)}</td>
    </tr>
    <tr>
      <td style="padding:6px 0;color:#6b7280;vertical-align:top;">分支</td>
      <td style="padding:6px 0;"><code style="background:#f3f4f6;padding:1px 6px;border-radius:3px;font-size:13px;">${escapeHtml(input.sourceBranch)}</code> → <code style="background:#f3f4f6;padding:1px 6px;border-radius:3px;font-size:13px;">${escapeHtml(input.targetBranch)}</code></td>
    </tr>
    <tr>
      <td style="padding:6px 0;color:#6b7280;vertical-align:top;">作者</td>
      <td style="padding:6px 0;">${escapeHtml(input.authorName)}（@${escapeHtml(input.authorUsername)}）</td>
    </tr>
    <tr>
      <td style="padding:6px 0;color:#6b7280;vertical-align:top;">状态</td>
      <td style="padding:6px 0;">所有冲突已解决、检查通过，可以合并</td>
    </tr>
    ${taskRow}
  </table>

  <a href="${safeUrl(input.mrUrl)}" style="display:inline-block;padding:10px 24px;background:#1f75cb;color:#fff;text-decoration:none;border-radius:6px;font-size:14px;font-weight:500;">前往合并 →</a>

  <p style="margin:24px 0 0;color:#9ca3af;font-size:12px;line-height:1.6;">此邮件由 GitLab webhook 在 MR 进入可合并状态时自动发送。如已处理请忽略。</p>
</div>
`.trim()

  return { subject, html }
}

export interface UnresolvedDiscussion {
  body: string
  url: string
}

export interface UnresolvedMailInput {
  mrTitle: string
  mrIid: number | string
  projectPath: string
  sourceBranch: string
  targetBranch: string
  assigneeNames: string
  unresolvedCount: number
  discussions: UnresolvedDiscussion[]
  mrUrl: string
  tbIds: string[]
}

/**
 * 渲染「MR 有未解决议题」邮件主题与 HTML 正文。
 * 风格与 renderMergeableMail 一致，差异：红色标签、评审人行、议题列表、红色按钮。
 * @param input MR 必要字段 + 未解决议题列表
 * @returns { subject, html }
 */
export const renderUnresolvedMail = (
  input: UnresolvedMailInput,
): { subject: string; html: string } => {
  const subject = `您的 MR 有未解决的 threads，请及时处理`

  const taskRow =
    input.tbIds.length > 0
      ? `<tr>
      <td style="padding:6px 0;color:#6b7280;vertical-align:top;">任务</td>
      <td style="padding:6px 0;">${input.tbIds
        .map(
          (id) =>
            `<a href="https://www.teambition.com/task/${id}" style="color:#0969da;text-decoration:none;">${escapeHtml(id)}</a>`,
        )
        .join('、')}</td>
    </tr>`
      : ''

  const discussionList =
    input.discussions.length > 0
      ? `<div style="margin-bottom:20px;">
    <p style="margin:0 0 8px;font-size:14px;font-weight:500;">未解决议题：</p>
    <ul style="margin:0;padding-left:20px;font-size:13px;color:#4b5563;line-height:1.8;">
      ${input.discussions
        .map(
          (d) =>
            `<li><a href="${safeUrl(d.url)}" style="color:#0969da;text-decoration:none;">${escapeHtml(d.body.slice(0, 100))}</a></li>`,
        )
        .join('\n      ')}
    </ul>
  </div>`
      : ''

  const html = `
<div style="font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;color:#1f2329;max-width:680px;margin:0 auto;padding:24px;">
  <h2 style="margin:0 0 8px;font-size:18px;font-weight:600;"><a href="${safeUrl(input.mrUrl)}" style="color:#0969da !important;text-decoration:none !important;">!${input.mrIid}</a>: ${escapeHtml(input.mrTitle)}</h2>
  <div style="display:inline-block;padding:2px 10px;border-radius:4px;background:#fef2f2;color:#dc2626;font-size:12px;font-weight:500;margin-bottom:16px;">⚠ ${input.unresolvedCount} 条未解决议题</div>

  <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px;">
    <tr>
      <td style="padding:6px 0;color:#6b7280;width:90px;vertical-align:top;">项目</td>
      <td style="padding:6px 0;">${escapeHtml(input.projectPath)}</td>
    </tr>
    <tr>
      <td style="padding:6px 0;color:#6b7280;vertical-align:top;">分支</td>
      <td style="padding:6px 0;"><code style="background:#f3f4f6;padding:1px 6px;border-radius:3px;font-size:13px;">${escapeHtml(input.sourceBranch)}</code> → <code style="background:#f3f4f6;padding:1px 6px;border-radius:3px;font-size:13px;">${escapeHtml(input.targetBranch)}</code></td>
    </tr>
    <tr>
      <td style="padding:6px 0;color:#6b7280;vertical-align:top;">评审人</td>
      <td style="padding:6px 0;">${escapeHtml(input.assigneeNames)}</td>
    </tr>
    ${taskRow}
  </table>

  ${discussionList}

  <a href="${safeUrl(input.mrUrl)}" style="display:inline-block;padding:10px 24px;background:#dc2626;color:#fff;text-decoration:none;border-radius:6px;font-size:14px;font-weight:500;">前往处理 →</a>

  <p style="margin:24px 0 0;color:#9ca3af;font-size:12px;line-height:1.6;">此邮件由 GitLab webhook 在 MR 评审评论时自动发送。如已处理请忽略。</p>
</div>
`.trim()

  return { subject, html }
}

export interface NotifyFailMailInput {
  mrTitle: string
  mrIid: number | string
  mrUrl: string
  errorMessage: string
  retryCount: number
}

/**
 * 渲染「通知失败」邮件（评审人邮件未送达，提醒作者手动处理）。
 * 风格与其他模板一致，橙色警告标签 + 错误详情 + 红色按钮。
 */
export const renderNotifyFailMail = (
  input: NotifyFailMailInput,
): { subject: string; html: string } => {
  const subject = `[通知失败] 评审人邮件未送达：${input.mrTitle}`

  const html = `
<div style="font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;color:#1f2329;max-width:680px;margin:0 auto;padding:24px;">
  <h2 style="margin:0 0 8px;font-size:18px;font-weight:600;"><a href="${safeUrl(input.mrUrl)}" style="color:#0969da !important;text-decoration:none !important;">!${input.mrIid}</a>: ${escapeHtml(input.mrTitle)}</h2>
  <div style="display:inline-block;padding:2px 10px;border-radius:4px;background:#fff7ed;color:#ea580c;font-size:12px;font-weight:500;margin-bottom:16px;">⚠ 通知失败（已重试 ${input.retryCount} 次）</div>

  <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px;">
    <tr>
      <td style="padding:6px 0;color:#6b7280;width:90px;vertical-align:top;">错误</td>
      <td style="padding:6px 0;color:#dc2626;">${escapeHtml(input.errorMessage)}</td>
    </tr>
  </table>

  <p style="margin:0 0 16px;font-size:14px;color:#374151;">通知评审人合并的邮件未能送达，请手动通知评审人。</p>

  <a href="${safeUrl(input.mrUrl)}" style="display:inline-block;padding:10px 24px;background:#dc2626;color:#fff;text-decoration:none;border-radius:6px;font-size:14px;font-weight:500;">前往查看 →</a>

  <p style="margin:24px 0 0;color:#9ca3af;font-size:12px;line-height:1.6;">此邮件由 GitLab webhook 在通知失败时自动发送。</p>
</div>
`.trim()

  return { subject, html }
}
