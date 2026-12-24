#!/usr/bin/env node
/**
 * figmaListFiles — 枚举 Figma 团队目录下的文件清单（v2 folders 端点）。
 *
 * teamId 缺省读登录态（broker 的 FIGMA_TEAM_ID 经 /auth/figma/exchange 下发落盘）。
 * 目录快照缓存 6 小时（`.yunqudev/figma/catalog-<teamId>.json`），refresh 强制刷新。
 * Professional/教育版为平铺一层目录；Organization/Enterprise 嵌套目录递归（深度上限 3）。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { request } from '@easywork/figma'
import { readUserTokenFile } from '@easywork/shared'
import { figmaRootDir } from '../utils/figmaCache'

/** 目录快照缓存 TTL。 */
export const CATALOG_TTL_MS = 6 * 60 * 60 * 1000

/** 嵌套目录递归深度上限（防护异常深树）。 */
const MAX_FOLDER_DEPTH = 3

/** 目录内文件条目。 */
export interface FigmaCatalogFile {
  fileKey: string
  name: string
  folderPath: string
  lastModified: string
  thumbnailUrl?: string
}

/** 目录快照（落盘结构）。 */
interface CatalogCache {
  teamId: string
  fetchedAt: number
  folders: { id: string; name: string; path: string; files: FigmaCatalogFile[] }[]
}

/** listFiles 出参。 */
export interface ListFilesResult {
  teamId: string
  fromCache: boolean
  folderCount: number
  fileCount: number
  files: FigmaCatalogFile[]
}

/** listFiles 入参。 */
export interface ListFilesOptions {
  /** Figma 团队 ID；支持直接粘贴文件浏览器 team 页 URL（自动提取）；缺省读登录态 */
  teamId?: string
  /** 文件名/目录路径关键词过滤（不区分大小写） */
  keyword?: string
  /** 强制刷新目录快照（跳过缓存） */
  refresh?: boolean
}

/** 从 team 页 URL 或裸 ID 提取 teamId（如 https://www.figma.com/files/xxx/team/123/Name → 123）。 */
export function parseTeamId(input: string): string {
  const trimmed = input.trim()
  if (/^\d+$/.test(trimmed)) return trimmed
  const m = trimmed.match(/\/team\/(\d+)/)
  if (m) return m[1]!
  throw new Error(`无法从输入提取 teamId（期望纯数字 ID 或含 /team/<id> 的 URL），实际：${trimmed}`)
}

/** 读登录态默认 teamId（broker 下发落盘）。 */
function defaultTeamId(): string {
  const raw = readUserTokenFile()
  const teamId = String((raw?.figma as Record<string, unknown> | undefined)?.teamId ?? '')
  if (!teamId) {
    throw new Error(
      '未配置 teamId：请在 broker 服务配置 FIGMA_TEAM_ID 后重新 figma_login，或调用时显式传 teamId（支持粘贴文件浏览器 team 页 URL）。',
    )
  }
  return teamId
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

/** v2 folders API 基础地址（request 的 API_BASE 为 v1，v2 端点需传完整 URL）。 */
const V2_BASE = 'https://api.figma.com/v2'

/** v2 folders 响应的宽松解析（字段形态以官方 Folder/FolderFile 类型为准，兼容驼峰/下划线）。 */
interface FolderPayload {
  id: string
  name: string
}
interface FilePayload {
  key: string
  name: string
  last_modified?: string
  lastModified?: string
  thumbnail_url?: string
  thumbnailUrl?: string
}

function toCatalogFile(f: FilePayload, folderPath: string): FigmaCatalogFile {
  return {
    fileKey: f.key,
    name: f.name,
    folderPath,
    lastModified: String(f.last_modified ?? f.lastModified ?? ''),
    ...(f.thumbnail_url || f.thumbnailUrl
      ? { thumbnailUrl: String(f.thumbnail_url ?? f.thumbnailUrl) }
      : {}),
  }
}

/** 枚举团队目录树（串行 + 请求间隔，Tier 2 限流防护；429 退避由 request 层承担）。 */
async function fetchCatalog(
  teamId: string,
  fetcher: typeof request,
): Promise<CatalogCache['folders']> {
  const top = (await fetcher(`${V2_BASE}/teams/${teamId}/folders`)) as { folders?: FolderPayload[] }
  const result: CatalogCache['folders'] = []

  const walk = async (id: string, name: string, path: string, depth: number): Promise<void> => {
    const listing = (await fetcher(`${V2_BASE}/folders/${id}/files`, {
      query: { branch_data: false },
    })) as { files?: FilePayload[] }
    result.push({
      id,
      name,
      path,
      files: (listing.files ?? []).map((f) => toCatalogFile(f, path)),
    })
    if (depth >= MAX_FOLDER_DEPTH) return
    const subs = (await fetcher(`${V2_BASE}/folders/${id}/folders`)) as {
      folders?: FolderPayload[]
    }
    for (const sub of subs.folders ?? []) {
      await sleep(300)
      await walk(sub.id, sub.name, path === '' ? sub.name : `${path} / ${sub.name}`, depth + 1)
    }
  }

  for (const folder of top.folders ?? []) {
    await sleep(300)
    await walk(folder.id, folder.name, folder.name, 1)
  }
  return result
}

/**
 * 枚举团队目录文件清单（带快照缓存与关键词过滤）。
 * @param opts teamId（缺省登录态）/ keyword / refresh
 * @param fetcher 请求函数（默认真实 Figma API，测试注入用）
 */
export async function figmaListFiles(
  opts: ListFilesOptions = {},
  fetcher: typeof request = request,
): Promise<ListFilesResult> {
  const teamId = opts.teamId ? parseTeamId(opts.teamId) : defaultTeamId()
  const file = resolve(figmaRootDir(), `catalog-${teamId}.json`)

  let catalog: CatalogCache | null = existsSync(file)
    ? (JSON.parse(readFileSync(file, 'utf8')) as CatalogCache)
    : null
  if (catalog && (opts.refresh || Date.now() - catalog.fetchedAt >= CATALOG_TTL_MS)) {
    catalog = null
  }

  let fromCache = true
  if (!catalog || catalog.teamId !== teamId) {
    fromCache = false
    catalog = { teamId, fetchedAt: Date.now(), folders: await fetchCatalog(teamId, fetcher) }
    try {
      mkdirSync(resolve(file, '..'), { recursive: true })
      writeFileSync(file, JSON.stringify(catalog, null, 2) + '\n', 'utf8')
    } catch (err) {
      process.stderr.write(`目录快照写入失败（非阻断）：${(err as Error).message}\n`)
    }
  }

  const all = catalog.folders.flatMap((f) => f.files)
  const kw = opts.keyword?.toLowerCase()
  const files = kw
    ? all.filter(
        (f) => f.name.toLowerCase().includes(kw) || f.folderPath.toLowerCase().includes(kw),
      )
    : all
  return {
    teamId,
    fromCache,
    folderCount: catalog.folders.length,
    fileCount: files.length,
    files: files.slice(0, 100),
  }
}
