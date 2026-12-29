#!/usr/bin/env node
/**
 * dingtalkDoc — 统一的钉钉文档获取工具，返回 Markdown 内容。
 *
 * 输入格式（自动识别）：
 *   - 任意钉钉文档/钉盘/知识库 URL（含 /nodes/{id}、document/edit?docKey=...、document/preview?dentryKey=... 等，支持从分享文案中提取 URL）→ 自动解析 dentryUuid 后导出
 *   - 裸 dentryUuid（20+ 位字母数字）→ 直接导出
 *   - 裸 docKey / dentryKey（12–19 位字母数字）→ 优先走 API 解析 dentryUuid，失败则降级按文档名搜索
 *   - 文档名（含中文/空格/特殊字符）→ 搜索 → OSS 下载 → 不支持则降级 export
 *
 * 路径分流：
 *   - 在线文档 → export 转换（钉钉服务端转 Markdown，已清理 HTML 标签）
 *   - 钉盘上传文件 → OSS 原始下载（保留原始格式）
 */

import {
  exportDocToMarkdown,
  downloadFileByDentryUuid,
  downloadFileByName,
  resolveDocDentryUuid,
} from '@easywork/dingtalk'

/** fetchDingTalkDoc 的可注入依赖（便于单测隔离）。 */
export interface DingTalkDocDeps {
  resolveDocDentryUuid: (urlOrKey: string) => Promise<string>
  exportDocToMarkdown: (dentryUuid: string) => Promise<string>
  downloadFileByDentryUuid: (dentryUuid: string) => Promise<Buffer>
  downloadFileByName: (name: string) => Promise<{ name: string; buffer: Buffer }>
}

const DEFAULT_DEPS: DingTalkDocDeps = {
  resolveDocDentryUuid,
  exportDocToMarkdown,
  downloadFileByDentryUuid,
  downloadFileByName,
}

const AUTH_ERROR_MARKERS = [
  '未登录钉钉',
  '缺少 unionId',
  '未配置 brokerUrl',
  '获取钉钉企业 token 失败',
]

/** 从输入中提取第一个合法的 HTTP(S) URL（兼容直接贴链接或钉钉分享文案）。 */
export function extractUrlFromInput(input: string): string | null {
  const match = input.match(/https?:\/\/[^\s<>'"）】》」』，。；！？]+/i)
  if (!match) return null
  const candidate = match[0].replace(/[),.;!?"'>]+$/, '')
  try {
    return new URL(candidate).toString()
  } catch {
    return null
  }
}

function isAuthError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  return AUTH_ERROR_MARKERS.some((marker) => msg.includes(marker))
}

/**
 * 通过 dentryUuid 拉取内容：优先走在线文档 Markdown 导出，
 * 若服务端拒绝导出（常见于钉盘上传文件），降级走 OSS 原始下载。
 */
async function fetchByDentryUuid(
  dentryUuid: string,
  deps: DingTalkDocDeps,
): Promise<{ content: string; fileName: string }> {
  process.stderr.write(`正在导出钉钉文档：${dentryUuid}...\n`)
  try {
    return { content: await deps.exportDocToMarkdown(dentryUuid), fileName: `${dentryUuid}.md` }
  } catch (exportErr) {
    const msg = exportErr instanceof Error ? exportErr.message : String(exportErr)
    if (!msg.includes('提交钉钉文档导出失败') || /提交钉钉文档导出失败：401\b/.test(msg)) {
      throw exportErr
    }
    process.stderr.write('在线文档导出失败，尝试降级到钉盘 OSS 原始下载...\n')
    try {
      const buffer = await deps.downloadFileByDentryUuid(dentryUuid)
      return { content: buffer.toString('utf8'), fileName: dentryUuid }
    } catch {
      throw exportErr
    }
  }
}

/**
 * 核心入口：获取钉钉文档内容（Markdown 或原始文件内容）。
 * @param input 钉钉文档 URL（任意形态或含链接的分享文案）、裸 dentryUuid / docKey / dentryKey 或文档名
 * @param deps 可选依赖注入（测试用）
 * @returns { content, fileName }
 */
export async function fetchDingTalkDoc(
  input: string,
  deps: DingTalkDocDeps = DEFAULT_DEPS,
): Promise<{ content: string; fileName: string }> {
  const trimmed = input?.trim()
  if (!trimmed) throw new Error('缺少参数：必须传入钉钉文档 URL、dentryUuid 或文档名')

  const extractedUrl = extractUrlFromInput(trimmed)
  if (extractedUrl) {
    const dentryUuid = await deps.resolveDocDentryUuid(extractedUrl)
    return fetchByDentryUuid(dentryUuid, deps)
  }

  // 裸 dentryUuid（20+ 位纯字母数字，无空格）
  if (/^[A-Za-z0-9]{20,}$/.test(trimmed)) {
    return fetchByDentryUuid(trimmed, deps)
  }

  // 裸 docKey / dentryKey（12–19 位纯字母数字）：优先解析，失败则降级按文档名搜索
  if (/^[A-Za-z0-9]{12,19}$/.test(trimmed)) {
    let resolvedUuid: string | null = null
    try {
      resolvedUuid = await deps.resolveDocDentryUuid(trimmed)
    } catch (err) {
      if (isAuthError(err)) throw err
    }
    if (resolvedUuid) {
      return fetchByDentryUuid(resolvedUuid, deps)
    }
  }

  // 文档名 → 搜索 → OSS 下载（不支持则降级 export）
  process.stderr.write(`正在搜索文档："${trimmed}"...\n`)
  const { name, buffer } = await deps.downloadFileByName(trimmed)
  return { content: buffer.toString('utf8'), fileName: name }
}
