#!/usr/bin/env node
/**
 * figmaToCode — Figma 设计稿 → React JSX（确定性优先管道）。
 *
 * 用法：node figmaToCode.js <figmaUrl>
 *
 * 管道：request 拿完整节点树 → loadRegistry → simplifyTree → serializeTree → stdout JSON。
 * 确定性部分（映射/黑盒/散装转换/序列化）全在此完成，不调 LLM。
 */
import { request } from '@easywork/figma'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadRegistry, loadLayoutConfig, loadTextConfig } from '../utils/figmaRegistry'
import { simplifyTree, type SimplifiedNode } from '../utils/figmaSimplify'
import { serializeTree, type SerializeResult } from '../utils/figmaJsxSerializer'
import { detectRepeatGroups } from '../utils/figmaRepeatDetect'
import { extractIrFrame } from '../utils/figmaIrExtract'
import type { FigmaComponentsMap, FigmaComponentSetsMap } from '../utils/figmaIr'
import { resolveProjectRoot } from '../utils/projectRoot'

/** 解析 Figma URL → { fileKey, nodeId }。 */
export function parseFigmaUrl(input: string): { fileKey: string; nodeId: string } {
  const url = new URL(input)
  const segments = url.pathname.split('/').filter(Boolean)
  if (segments.length < 2 || segments[0]!.toLowerCase() !== 'design') {
    throw new Error(`path 格式非法，期望 /design/<fileKey>/...，实际：${url.pathname}`)
  }
  const fileKey = segments[1]!
  const nodeIdRaw = url.searchParams.get('node-id') ?? extractNodeIdFromHash(url.hash)
  if (!nodeIdRaw) throw new Error('缺少 node-id 参数，无法定位节点')
  return { fileKey, nodeId: nodeIdRaw.replace(/-/g, ':') }
}

export function extractNodeIdFromHash(hash: string): string | null {
  if (!hash) return null
  const h = hash.startsWith('#') ? hash.slice(1) : hash
  const eqMatch = h.match(/node-id=([^&]+)/i)
  if (eqMatch) return eqMatch[1]!
  if (/^\d+-\d+$/.test(h)) return h
  return null
}

/** Figma 文件下载类请求超时：大文件（v6.0.0+）实测 2 分钟以上，60s 会误报超时。 */
const FILE_REQUEST_TIMEOUT = 180000

/**
 * 加载 Figma 节点树。缓存统一落 `<项目根>/.yunqudev/figma/<fileKey>/<nodeId>.figma.json`
 * （figma 三工具共用；旧任务目录 `.yunqudev/workflow/` 缓存机制已废弃）。
 * 缓存不存在才请求 API，成功后回写。
 * @param _input 原始输入 URL（保留签名兼容；nodeId 已由调用方解析，不再需要从此截断哈希）
 * @param fileKey Figma fileKey
 * @param nodeId 冒号格式 nodeId（落盘文件名与兜底请求均使用）
 * @param fetcher 请求函数（默认真实 Figma API，测试注入用）
 * @returns document 为节点树根；components/componentSets 为 Figma 响应自带的
 *          组件映射（IR 提取组件事实用，实例改名后仍能反查主组件名）
 */
export async function loadFigmaNodeTree(
  _input: string,
  fileKey: string,
  nodeId: string,
  fetcher: typeof request = request,
): Promise<{
  document: Record<string, unknown> | undefined
  components?: FigmaComponentsMap
  componentSets?: FigmaComponentSetsMap
}> {
  const safeId = nodeId.replace(/:/g, '-')
  const fileName = `${safeId}.figma.json`

  const figmaCacheFile = resolve(resolveProjectRoot(), '.yunqudev', 'figma', fileKey, fileName)
  if (existsSync(figmaCacheFile)) {
    process.stderr.write(`从缓存读取：${figmaCacheFile}\n`)
    return readNodeTreeFile(figmaCacheFile)
  }

  // 兜底：缓存不存在才请求 API（大文件超时放大到 3 分钟）
  process.stderr.write('缓存不存在，请求 Figma API...\n')
  const data = (await fetcher(`/files/${fileKey}/nodes`, {
    query: { ids: nodeId },
    timeout: FILE_REQUEST_TIMEOUT,
  })) as {
    nodes?: Record<
      string,
      {
        document?: Record<string, unknown>
        components?: FigmaComponentsMap
        componentSets?: FigmaComponentSetsMap
      }
    >
  }

  // API 成功后回写缓存，重跑直接读盘不再拉取
  try {
    mkdirSync(resolve(figmaCacheFile, '..'), { recursive: true })
    writeFileSync(figmaCacheFile, JSON.stringify(data), 'utf8')
    process.stderr.write(`已回写缓存：${figmaCacheFile}\n`)
  } catch (err) {
    process.stderr.write(`回写缓存失败（非阻断）：${(err as Error).message}\n`)
  }
  const node = data.nodes ? Object.values(data.nodes)[0] : undefined
  return {
    document: node?.document,
    ...(node?.components ? { components: node.components } : {}),
    ...(node?.componentSets ? { componentSets: node.componentSets } : {}),
  }
}

/** 读节点树缓存 JSON，提取 document 与 components/componentSets（旧缓存无后两者时为 undefined）。 */
function readNodeTreeFile(file: string): {
  document: Record<string, unknown> | undefined
  components?: FigmaComponentsMap
  componentSets?: FigmaComponentSetsMap
} {
  const data = JSON.parse(readFileSync(file, 'utf8')) as {
    nodes?: Record<
      string,
      {
        document?: Record<string, unknown>
        components?: FigmaComponentsMap
        componentSets?: FigmaComponentSetsMap
      }
    >
  }
  const node = data.nodes ? Object.values(data.nodes)[0] : undefined
  return {
    document: node?.document,
    ...(node?.components ? { components: node.components } : {}),
    ...(node?.componentSets ? { componentSets: node.componentSets } : {}),
  }
}

/**
 * 画板拆分判定：传入节点是 CANVAS / SECTION，或直接子节点含 ≥2 个 FRAME 时按画板拆分。
 * @param root 节点树根
 * @returns 是否需要拆分
 */
export function shouldSplitFrames(root: Record<string, unknown>): boolean {
  const type = String(root.type ?? '')
  if (type === 'CANVAS' || type === 'SECTION') return true
  const children = (root.children as Record<string, unknown>[] | undefined) ?? []
  return children.filter((c) => String(c.type ?? '') === 'FRAME').length >= 2
}

/**
 * 核心入口：解析 Figma URL 并生成 React JSX 代码。
 * 画板感知：传入节点是 CANVAS / SECTION 或直接子节点含多个 FRAME 时按画板拆分，
 * 每个画板生成独立 .tsx + meta；非 FRAME 顶层子节点（如参考截图）跳过并列入 meta.skipped。
 * @param input Figma 设计稿 URL（须含 /design/<fileKey>/ 与 node-id）
 * @returns 单画板（未拆分）时 { tsx, metaFile, meta } 或 fallback { tsxSource, ... }；
 *          拆分时 { frames, outputs: [{ frameId, frameName, tsx, metaFile }], skipped }
 */
export async function figmaToCode(input: string): Promise<unknown> {
  if (!input) throw new Error('缺少参数：必须传入 Figma URL')

  const { fileKey, nodeId } = parseFigmaUrl(input)
  process.stderr.write(`正在生成代码：fileKey=${fileKey}, nodeId=${nodeId}...\n`)

  // 1. 拿完整节点树：优先读缓存（.yunqudev/figma/<fileKey>/），不存在才请求 API。
  const {
    document: root,
    components,
    componentSets,
  } = await loadFigmaNodeTree(input, fileKey, nodeId)
  if (!root) throw new Error('未找到目标节点')

  // 2. 加载 registry + 壳层剔除配置 + 文本组件配置
  const registry = loadRegistry()
  const layout = loadLayoutConfig()
  const textComponent = loadTextConfig()

  // 3. 画板拆分判定
  const rootRaw = root as Record<string, unknown>
  const split = shouldSplitFrames(rootRaw)
  const outDir = resolve(resolveProjectRoot(), '.yunqudev', 'figma', fileKey, 'code')
  const id = nodeId.replace(/:/g, '-')

  if (split) {
    const children = ((rootRaw.children as Record<string, unknown>[] | undefined) ?? []).filter(
      (c) => c.visible !== false,
    )
    const frameNodes = children.filter((c) => String(c.type ?? '') === 'FRAME')
    const skipped = children
      .filter((c) => String(c.type ?? '') !== 'FRAME')
      .map((c) => ({ id: String(c.id), name: String(c.name ?? ''), type: String(c.type ?? '') }))
    mkdirSync(outDir, { recursive: true })
    const outputs = frameNodes.map((frame) => {
      const frameId = String(frame.id)
      const simplified = simplifyTree(frame, registry, layout)
      const result =
        simplified === null
          ? ({ tsx: '', imports: [], unresolved: [] } as SerializeResult)
          : serializeTree(simplified, textComponent)
      const meta = {
        figmaName: String(frame.name ?? ''),
        resolvedNodes: simplified ? countResolved(simplified) : 0,
        unresolvedNodes: result.unresolved.length,
        ...(simplified ? {} : { error: '画板不可见' }),
      }
      const componentName = toComponentName(String(frame.name ?? ''), frameId.replace(/:/g, '-'))
      const paths = writeArtifacts(outDir, frameId, simplified, result, meta, componentName)
      return { frameId, frameName: String(frame.name ?? ''), tsx: paths.tsx, metaFile: paths.meta }
    })
    return {
      frames: frameNodes.map((f) => ({
        id: String(f.id),
        name: String(f.name ?? ''),
        type: String(f.type ?? ''),
      })),
      outputs,
      ...(skipped.length > 0 ? { skipped } : {}),
    }
  }

  // 4. 单画板（未拆分）路径：瘦身为根节点本身
  const simplified = simplifyTree(rootRaw, registry, layout)
  if (!simplified) {
    return { tsx: '', imports: [], unresolved: [], meta: { error: '根节点不可见' } }
  }
  const result = serializeTree(simplified, textComponent)

  // 5. IR 产物落盘（确定性事实提取，供宿主 agent 做语义选型）：
  //    `ir-<nodeId>.json`（IR 树）— LLM 结合组件库清单与 _conventions 决策出
  //    `semantic-<nodeId>.json`（语义树）后，可用 figmaIrRender 渲染回 TSX。
  let irFile: string | null = null
  try {
    const irFrame = extractIrFrame(rootRaw, components, componentSets)
    if (irFrame) {
      mkdirSync(outDir, { recursive: true })
      irFile = resolve(outDir, `ir-${id}.json`)
      writeFileSync(irFile, JSON.stringify(irFrame, null, 2) + '\n', 'utf8')
    }
  } catch (err) {
    process.stderr.write(`IR 落盘失败（非阻断）：${(err as Error).message}\n`)
  }

  // 6. 中间产物落盘——stdout 不稳定可能被截断，通过文件交接给 AI
  const repeatGroups = detectRepeatGroups(simplified)
  const meta = {
    figmaName: rootRaw.name,
    resolvedNodes: countResolved(simplified),
    unresolvedNodes: result.unresolved.length,
    ...(repeatGroups.length > 0 ? { repeatGroups } : {}),
  }
  const componentName = toComponentName(String(rootRaw.name ?? ''), id)
  let paths: { tsx: string; meta: string } | null = null
  try {
    mkdirSync(outDir, { recursive: true })
    paths = writeArtifacts(outDir, nodeId, simplified, result, meta, componentName)
    process.stderr.write(`中间产物已落盘到：${outDir}\n`)
  } catch (err) {
    process.stderr.write(`中间产物落盘失败（非阻断）：${(err as Error).message}\n`)
  }

  // 7. 输出：落盘成功则返回 .tsx 路径 + 伴随 meta JSON 路径；落盘失败则 fallback 全量返回源码
  if (paths) {
    return {
      tsx: paths.tsx,
      metaFile: paths.meta,
      meta,
      ...(irFile ? { irFile } : {}),
    }
  }
  return {
    tsxSource: buildTsxSource(result.imports, result.tsx, componentName),
    componentName,
    imports: result.imports,
    unresolved: result.unresolved,
    meta,
    ...(irFile ? { irFile } : {}),
  }
}

/**
 * 写单个节点的三份产物（tree JSON / code tsx / meta JSON）到指定目录。
 * @param outDir 输出目录
 * @param nodeId 冒号格式 nodeId，文件名转横线
 * @returns { tree, tsx, meta } 文件绝对路径
 */
function writeArtifacts(
  outDir: string,
  nodeId: string,
  simplified: SimplifiedNode | null,
  code: SerializeResult,
  meta: Record<string, unknown>,
  componentName: string,
): { tree: string; tsx: string; meta: string } {
  const id = nodeId.replace(/:/g, '-')
  const treeArtifact = resolve(outDir, `figma-tree-${id}.json`)
  const tsxArtifact = resolve(outDir, `figma-code-${id}.tsx`)
  const metaArtifact = resolve(outDir, `figma-meta-${id}.json`)
  if (simplified) {
    writeFileSync(treeArtifact, JSON.stringify(simplified, null, 2) + '\n', 'utf8')
  }
  writeFileSync(tsxArtifact, buildTsxSource(code.imports, code.tsx, componentName), 'utf8')
  writeFileSync(
    metaArtifact,
    JSON.stringify(
      { componentName, imports: code.imports, unresolved: code.unresolved, meta },
      null,
      2,
    ) + '\n',
    'utf8',
  )
  return { tree: treeArtifact, tsx: tsxArtifact, meta: metaArtifact }
}

/**
 * 把 figma-to-react 中间产物落盘到指定目录（dumpFigmaArtifacts，保留旧签名供外部调用）。
 * - `figma-tree-<nodeId>.json`：simplifyTree 产出的 SimplifiedNode 树
 * - `figma-code-<nodeId>.tsx`：**完整可运行的组件文件**（import 块 + export default function + 序列化 jsx）
 * - `figma-meta-<nodeId>.json`：伴随元信息（componentName / imports / unresolved / meta），供 AI 处理未解析节点
 * 文件名带 nodeId 以区分同一任务的多个设计稿。
 * @param taskDir 任务目录（.yunqudev/workflow/<tbId>）
 * @param nodeId 冒号格式 nodeId（如 781:21071），文件名转为横线格式
 * @param simplified simplifyTree 产出的树
 * @param code serializeTree 产出的结果（tsx / imports / unresolved）
 * @param meta 统计 meta（figmaName / resolvedNodes / unresolvedNodes / repeatGroups）
 * @param componentName 派生的组件名（写入函数声明）
 */
export function dumpFigmaArtifacts(
  taskDir: string,
  nodeId: string,
  simplified: SimplifiedNode,
  code: SerializeResult,
  meta: Record<string, unknown>,
  componentName: string,
): { tsxArtifact: string; metaArtifact: string; treeArtifact: string } {
  const outDir = resolve(taskDir, 'figma-out')
  mkdirSync(outDir, { recursive: true })
  const r = writeArtifacts(outDir, nodeId, simplified, code, meta, componentName)
  return { tsxArtifact: r.tsx, metaArtifact: r.meta, treeArtifact: r.tree }
}

/**
 * 组装完整可运行的 .tsx 源码：import 块 + 函数组件（return 序列化出的 jsx 片段）。
 * @param imports import 语句行（已去重合并）
 * @param tsx 序列化出的 jsx 片段（无外层函数）
 * @param componentName 组件名（PascalCase）
 */
export function buildTsxSource(imports: string[], tsx: string, componentName: string): string {
  const head = imports.length > 0 ? `${imports.join('\n')}\n\n` : ''
  const body = tsx || '{/* TODO: 根节点无可见内容 */}'
  const padded = body
    .split('\n')
    .map((line) => (line.length > 0 ? `    ${line}` : line))
    .join('\n')
  return `${head}export default function ${componentName}() {\n  return (\n${padded}\n  )\n}\n`
}

/**
 * 从 Figma 节点名生成合法的 PascalCase 组件名；提取不到有效字符时回退到 FigmaComponent_<id>。
 * @param raw Figma 节点原始名（可含中文/空格/符号）
 * @param nodeIdDash 横线格式 nodeId，用于回退命名
 */
export function toComponentName(raw: string, nodeIdDash: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9\u4e00-\u9fa5]+/g, ' ').trim()
  const parts = cleaned.split(/\s+/).filter(Boolean)
  let name = parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('')
  if (name && !/^[A-Za-z\u4e00-\u9fa5]/.test(name)) name = `Figma${name}`
  return name || `FigmaComponent_${nodeIdDash}`
}

/** 统计黑盒节点数。 */
function countResolved(node: { resolved?: unknown; children?: unknown[] }): number {
  let n = node.resolved ? 1 : 0
  if (Array.isArray(node.children))
    for (const c of node.children) n += countResolved(c as typeof node)
  return n
}
