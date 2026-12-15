#!/usr/bin/env node
/**
 * figmaExportImage — 把 Figma 节点（通常是画板）渲染成图片下载到本地。
 *
 * GET /v1/images/:key（ids 逗号分隔批量）→ 逐个下载 S3 链接落盘。
 * 图片缓存走版本感知（figmaCache）：file-meta 在 TTL 信任窗口内且图片与 .src 凭证齐全时
 * 复用已下载文件，不重调 API。落盘目录：有 url（含 node-id）时 `<fileKey>/<nodeId>/image/`，
 * 否则 `<fileKey>/`。缓存文件名含 scale/format（`<nodeId>@2x.png`），同节点不同参数互不覆盖。
 * 单个节点导出失败（images[id] === null）在结果里标注原因，不整体失败。
 */
import { existsSync, mkdirSync, writeFile } from 'node:fs'
import { promisify } from 'node:util'
import { resolve } from 'node:path'
import { request } from '@easywork/figma'
import { parseFigmaUrl } from './figmaToCode'
import { resolveProjectRoot } from '../utils/projectRoot'
import { isMetaFresh, normalizeNodeIdDash, readFileMetaCache } from '../utils/figmaCache'

/** 单节点导出结果。 */
export interface ExportedImage {
  nodeId: string
  /** 本地绝对路径；失败时为 undefined。 */
  file?: string
  /** 失败原因（节点不可渲染 / 无权限 / 下载失败）。 */
  error?: string
}

/** figmaExportImage 入参。 */
export interface ExportOptions {
  /** Figma fileKey（与 url 二选一）。 */
  fileKey?: string
  /** Figma URL（含 fileKey）。 */
  url?: string
  /** 要导出的节点 id 列表（冒号或横线格式均可）。 */
  nodeIds: string[]
  /** 缩放倍数，默认 1，最大 4。 */
  scale?: number
  /** 图片格式，默认 png。 */
  format?: 'png' | 'jpg'
}

/**
 * 核心：批量导出节点图片并落盘。
 * @param opts fileKey/url + nodeIds + scale + format
 * @param fetcher Figma API 请求函数（测试注入用）
 * @param download 下载函数（默认全局 fetch，测试注入用）
 */
export async function figmaExportImage(
  opts: ExportOptions,
  fetcher: typeof request = request,
  download: typeof fetch = fetch,
): Promise<{ images: ExportedImage[] }> {
  let fileKey = opts.fileKey
  if (!fileKey && opts.url) fileKey = parseFigmaUrl(opts.url).fileKey
  if (!fileKey) throw new Error('缺少参数：必须传 url 或 fileKey')
  if (!opts.nodeIds?.length) throw new Error('缺少参数：必须传 nodeIds')

  const scale = Math.min(Math.max(opts.scale ?? 1, 1), 4)
  const format = opts.format ?? 'png'
  const ids = opts.nodeIds.map((id) => id.replace(/-/g, ':')).join(',')

  // 落盘目录：有 url（含 node-id）时归入 <fileKey>/<nodeId>/image/，否则按 fileKey 根目录
  const entryNodeId = opts.url ? safeNodeIdFromUrl(opts.url) : null
  const baseDir = entryNodeId
    ? resolve(resolveProjectRoot(), '.yunqudev', 'figma', fileKey, entryNodeId, 'image')
    : resolve(resolveProjectRoot(), '.yunqudev', 'figma', fileKey)
  mkdirSync(baseDir, { recursive: true })

  // 版本感知缓存命中判定：file-meta 缓存存在（有 version）且在 TTL 信任窗口内，
  // 且目标图片文件与 .src 下载凭证齐全 → 视为同版本产物，直接复用，不调 API 不重下载。
  const cachedMeta = readFileMetaCache(fileKey)
  const cacheSuffix = scale === 1 ? '' : `@${scale}x`
  const cachedFileFor = (id: string): string =>
    resolve(baseDir, `${normalizeNodeIdDash(id)}${cacheSuffix}.${format}`)
  if (cachedMeta && isMetaFresh(cachedMeta)) {
    const allCached = opts.nodeIds.every((rawId) => {
      const f = cachedFileFor(rawId.replace(/-/g, ':'))
      return existsSync(f) && existsSync(`${f}.src`)
    })
    if (allCached) {
      process.stderr.write(`图片缓存命中（version=${cachedMeta.version}），跳过 API 调用\n`)
      return {
        images: opts.nodeIds.map((rawId) => ({
          nodeId: rawId.replace(/-/g, ':'),
          file: cachedFileFor(rawId.replace(/-/g, ':')),
        })),
      }
    }
  }

  process.stderr.write(`正在导出图片：fileKey=${fileKey}, nodes=${opts.nodeIds.length}...\n`)
  const data = (await fetcher(`/images/${fileKey}`, {
    query: { ids, format, scale },
    timeout: 60000,
  })) as { images?: Record<string, string | null> }
  const imageMap = data.images ?? {}

  const images: ExportedImage[] = []
  for (const rawId of opts.nodeIds) {
    const id = rawId.replace(/-/g, ':')
    const link = imageMap[id]
    if (!link) {
      images.push({
        nodeId: id,
        error: 'Figma 未返回图片链接（节点不可渲染或无权限）',
      })
      continue
    }
    const file = cachedFileFor(id)
    try {
      const res = await download(link)
      if (!res.ok) {
        images.push({ nodeId: id, error: `图片下载失败 HTTP ${res.status}` })
        continue
      }
      const buf = Buffer.from(await res.arrayBuffer())
      await promisify(writeFile)(file, buf)
      // 写 .src 标记（记录下载时的 S3 链接），作为「该图来自成功下载」的凭证参与缓存判定
      await promisify(writeFile)(`${file}.src`, JSON.stringify({ link, at: Date.now() }), 'utf8')
      images.push({ nodeId: id, file })
    } catch (err) {
      images.push({ nodeId: id, error: `图片下载失败：${(err as Error).message}` })
    }
  }
  return { images }
}

/** 从 url 安全提取 node-id（横线格式），解析失败返回 null。 */
function safeNodeIdFromUrl(url: string): string | null {
  try {
    const { nodeId } = parseFigmaUrl(url)
    return normalizeNodeIdDash(nodeId)
  } catch {
    return null
  }
}
