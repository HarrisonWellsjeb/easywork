#!/usr/bin/env node
/**
 * dingtalkDoc — 统一的钉钉文档获取工具，输出 Markdown 到 stdout。
 *
 * 用法：
 *   node dingtalkDoc.js <url或nodeId或文档名> [--out <路径>]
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
import { writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs'
import { dirname, join, isAbsolute, resolve } from 'node:path'

/** 判断输入是否为 URL。 */
function isUrl(input: string): boolean {
  return input.startsWith('http://') || input.startsWith('https://')
}

/** 判断输入是否为裸 dentryUuid（20+ 位纯字母数字，无空格）。 */
function isDentryUuid(input: string): boolean {
  return /^[A-Za-z0-9]{20,}$/.test(input.trim())
}

/** 从 URL 解析 dentryUuid。 */
function parseDentryUuidFromUrl(urlStr: string): string | null {
  const url = new URL(urlStr)
  const pathMatch = url.pathname.match(/nodes\/([A-Za-z0-9]+)/)
  if (pathMatch) return pathMatch[1]
  return null
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  let outArg = ''
  const positional: string[] = []
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out' || args[i] === '-o') {
      outArg = args[++i] ?? ''
    } else {
      positional.push(args[i])
    }
  }

  const input = positional[0]
  if (!input) {
    process.stderr.write('用法: node dingtalkDoc.js <url或nodeId或文档名> [--out <路径>]\n')
    process.exit(1)
  }

  let content: string
  let fileName: string

  if (isUrl(input)) {
    const dentryUuid = parseDentryUuidFromUrl(input)
    if (dentryUuid) {
      process.stderr.write(`正在导出钉钉文档：${dentryUuid}...\n`)
      content = await exportDocToMarkdown(dentryUuid)
      fileName = `${dentryUuid}.md`
    } else {
      process.stderr.write(
        '错误：该链接无法直接解析（缺少 nodes/{id} 路径）。\n' +
          '请使用文档名搜索，或从钉钉「复制链接」获取 nodes/{id} 格式的链接。\n',
      )
      process.exit(1)
    }
  } else if (isDentryUuid(input)) {
    process.stderr.write(`正在导出钉钉文档：${input}...\n`)
    content = await exportDocToMarkdown(input)
    fileName = `${input}.md`
  } else {
    // 文档名 → 搜索 → OSS 下载（不支持则降级 export）
    process.stderr.write(`正在搜索文档："${input}"...\n`)
    const { name, buffer } = await downloadFileByName(input)
    content = buffer.toString('utf8')
    fileName = name
  }

  // --out：保存到文件，输出路径；否则输出内容到 stdout
  if (outArg) {
    let outPath: string
    if (existsSync(outArg) && statSync(outArg).isDirectory()) {
      outPath = join(outArg, fileName)
    } else {
      outPath = isAbsolute(outArg) ? outArg : resolve(outArg)
    }
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, content)
    process.stderr.write(`已保存：${outPath} (${content.length} 字符)\n`)
    process.stdout.write(outPath)
  } else {
    process.stdout.write(content)
  }
}

main().catch((err) => {
  process.stderr.write(`错误：${(err as Error).message}\n`)
  process.exit(1)
})
