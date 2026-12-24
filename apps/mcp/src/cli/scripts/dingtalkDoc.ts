#!/usr/bin/env node
/**
 * dingtalkDoc — 统一的钉钉文档获取工具，返回 Markdown 内容。
 *
 * 输入格式（自动识别）：
 *   - URL（nodes/{id}）→ 直接 export 导出
 *   - URL（dentryKey/docKey）→ 解析失败时报错提示用文档名
 *   - 裸 dentryUuid（20+ 位字母数字）→ 直接 export 导出
 *   - 文档名（含中文/空格/特殊字符）→ 搜索 → OSS 下载 → 不支持则降级 export
 *
 * 路径分流：
 *   - 在线文档 → export 转换（钉钉服务端转 Markdown，已清理 HTML 标签）
 *   - 钉盘上传文件 → OSS 原始下载（保留原始格式）
 */

import { exportDocToMarkdown, downloadFileByName } from '@easywork/dingtalk'

/** 从 URL 解析 dentryUuid。 */
function parseDentryUuidFromUrl(urlStr: string): string | null {
  const url = new URL(urlStr)
  const pathMatch = url.pathname.match(/nodes\/([A-Za-z0-9]+)/)
  if (pathMatch) return pathMatch[1]
  return null
}

/**
 * 核心入口：获取钉钉文档内容（Markdown 或原始文件内容）。
 * @param input URL（nodes/{id}）、裸 dentryUuid 或文档名
 * @returns { content, fileName }
 */
export async function fetchDingTalkDoc(
  input: string,
): Promise<{ content: string; fileName: string }> {
  if (!input) throw new Error('缺少参数：必须传入钉钉文档 URL、dentryUuid 或文档名')

  if (input.startsWith('http://') || input.startsWith('https://')) {
    const dentryUuid = parseDentryUuidFromUrl(input)
    if (dentryUuid) {
      process.stderr.write(`正在导出钉钉文档：${dentryUuid}...\n`)
      return { content: await exportDocToMarkdown(dentryUuid), fileName: `${dentryUuid}.md` }
    }
    throw new Error(
      '该链接无法直接解析（缺少 nodes/{id} 路径）。' +
        '请使用文档名搜索，或从钉钉「复制链接」获取 nodes/{id} 格式的链接。',
    )
  }
  // 裸 dentryUuid（20+ 位纯字母数字，无空格）
  if (/^[A-Za-z0-9]{20,}$/.test(input.trim())) {
    process.stderr.write(`正在导出钉钉文档：${input}...\n`)
    return { content: await exportDocToMarkdown(input), fileName: `${input}.md` }
  }
  // 文档名 → 搜索 → OSS 下载（不支持则降级 export）
  process.stderr.write(`正在搜索文档："${input}"...\n`)
  const { name, buffer } = await downloadFileByName(input)
  return { content: buffer.toString('utf8'), fileName: name }
}
