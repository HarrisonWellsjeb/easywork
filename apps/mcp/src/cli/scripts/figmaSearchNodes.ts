#!/usr/bin/env node
/**
 * figmaSearchNodes — 在 Figma 文件全树内按关键词搜索节点（名称/文本命中）。
 *
 * 单请求拉全树（figmaCache.loadFileTree，版本感知缓存），过滤全在本地完成，
 * 重复查询命中缓存零 API 调用。命中返回 nodeId 与直链 url，
 * 可直接投喂 figma_analyze / figma_inspect / figma_export_image / figma_to_code。
 */
import { request } from '@easywork/figma'
import { loadFileTree, normalizeNodeIdDash } from '../utils/figmaCache'

/** 遍历深度上限（防护异常深树；Figma 常规层级 < 12）。 */
const MAX_DEPTH = 12

/** 单个命中节点。 */
export interface NodeHit {
  id: string
  name: string
  type: string
  page: string
  /** 页面起的面包屑（最多 4 段） */
  path: string
  /** TEXT 节点命中时的文本片段（60 字） */
  text?: string
  /** 可直接用于 figma_analyze / figma_inspect 等工具的直链 */
  url: string
}

/** searchNodes 出参。 */
export interface SearchNodesResult {
  fileKey: string
  fileName: string
  /** 所在文件夹名（含「原型」即原型文件，与 figma_analyze 路由一致） */
  folderName: string
  /** 本次数据的缓存快照版本（1 小时信任窗口内不重查） */
  version: string
  /** 超大文件降级为名称索引（页面 + 顶层画板名），TEXT 文本不参与命中 */
  namesOnly?: boolean
  matchCount: number
  matches: NodeHit[]
}

/** searchNodes 入参。 */
export interface SearchNodesOptions {
  /** Figma 链接（design/file/proto 均可，无需 node-id）；与 fileKey 二选一 */
  url?: string
  /** Figma fileKey；与 url 二选一 */
  fileKey?: string
  /** 关键词列表（任一命中即返回，匹配节点名称与 TEXT 文本，不区分大小写） */
  keywords: string[]
  /** 节点类型白名单（如 FRAME / COMPONENT / TEXT）；缺省不过滤 */
  types?: string[]
  /** 返回条数上限，默认 50 */
  limit?: number
}

/** 从链接或裸 ID 提取 fileKey（/design/:key、/file/:key、/proto/:key）。 */
export function extractFileKey(input: string): string {
  const trimmed = input.trim()
  if (/^[A-Za-z0-9]+$/.test(trimmed) && trimmed.length === 22) return trimmed
  try {
    const segments = new URL(trimmed).pathname.split('/').filter(Boolean)
    if (
      segments.length >= 2 &&
      ['design', 'file', 'proto', 'figma'].includes(segments[0]!.toLowerCase())
    ) {
      return segments[1]!
    }
  } catch {
    // 非 URL，走兜底报错
  }
  throw new Error(
    `无法从输入提取 fileKey（期望 /design/<fileKey>/... 链接或 22 位 fileKey），实际：${trimmed}`,
  )
}

/**
 * 文件内节点搜索：单请求全树 + 本地关键词过滤。
 * @param opts url/fileKey 二选一 + keywords/types/limit
 * @param fetcher 请求函数（默认真实 Figma API，测试注入用）
 */
export async function figmaSearchNodes(
  opts: SearchNodesOptions,
  fetcher: typeof request = request,
): Promise<SearchNodesResult> {
  if (!opts.url && !opts.fileKey) throw new Error('url 与 fileKey 必须二选一')
  const fileKey = opts.fileKey ? extractFileKey(opts.fileKey) : extractFileKey(opts.url!)
  const keywords = opts.keywords.map((k) => k.toLowerCase()).filter(Boolean)
  if (keywords.length === 0) throw new Error('keywords 不能为空')
  const typeSet = opts.types ? new Set(opts.types.map((t) => t.toUpperCase())) : null
  const limit = opts.limit ?? 50

  const { tree, fileName, folderName, version, namesOnly } = await loadFileTree(fileKey, fetcher)

  const matches: NodeHit[] = []
  let matchCount = 0
  const pushHit = (
    node: Record<string, unknown>,
    page: string,
    path: string,
    textHit: string | undefined,
  ): void => {
    matchCount++
    if (matches.length >= limit) return
    const id = String(node.id ?? '')
    matches.push({
      id,
      name: String(node.name ?? ''),
      type: String(node.type ?? ''),
      page,
      path,
      ...(textHit ? { text: textHit } : {}),
      url: `https://www.figma.com/design/${fileKey}/${encodeURIComponent(fileName)}?node-id=${normalizeNodeIdDash(id)}`,
    })
  }

  const consider = (node: Record<string, unknown>, page: string, path: string[]): void => {
    const name = String(node.name ?? '')
    const isText = node.type === 'TEXT'
    const textContent = isText ? String(node.characters ?? '') : ''
    const nameHit = keywords.some((k) => name.toLowerCase().includes(k))
    const textHit =
      !nameHit && isText ? keywords.find((k) => textContent.toLowerCase().includes(k)) : undefined
    if ((nameHit || textHit !== undefined) && (!typeSet || typeSet.has(String(node.type ?? '')))) {
      const shownPath = path.length > 4 ? [...path.slice(0, 4), '…'] : path
      pushHit(
        node,
        page,
        shownPath.join(' / '),
        textHit !== undefined ? textContent.slice(0, 60) || undefined : undefined,
      )
    }
  }

  const walk = (
    node: Record<string, unknown> | undefined,
    page: string,
    path: string[],
    depth: number,
  ): void => {
    if (!node || depth > MAX_DEPTH) return
    const children = node.children as Record<string, unknown>[] | undefined
    for (const child of children ?? []) {
      const nextPath = [...path, String(child.name ?? '')]
      consider(child, page, nextPath)
      walk(child, page, nextPath, depth + 1)
    }
  }

  const pages = (tree.document as { children?: Record<string, unknown>[] } | undefined)?.children
  for (const page of pages ?? []) {
    const pageName = String(page.name ?? '')
    consider(page, pageName, [pageName])
    walk(page, pageName, [pageName], 0)
  }

  return {
    fileKey,
    fileName,
    folderName,
    version,
    ...(namesOnly ? { namesOnly } : {}),
    matchCount,
    matches,
  }
}
