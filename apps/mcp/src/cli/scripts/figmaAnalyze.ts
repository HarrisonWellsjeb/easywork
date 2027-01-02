#!/usr/bin/env node
/**
 * figmaAnalyze — Figma 链接分析（单入口，按文件夹自动路由）。
 *
 * figmaAnalyze：解析链接 → 缓存层拿节点树 + folder_name →
 *   - 原型（folder_name 含「原型」）：提取子树内全部 Dev Mode 注释（annotations）
 *     及关联节点位置（id / 坐标 / 父链），识别画板清单并无损提取需求说明类画板正文
 *     （或 includeText=true 时提取全部可见画板正文），生成需求说明 markdown → type: 'prototype'
 *   - 设计稿：画板清单 + 结构摘要（类型统计 / 文本预览）→ type: 'design'
 * 结构化结果直接返回，不落盘。
 */
import { request } from '@easywork/figma'
import { parseFigmaUrl } from './figmaToCode'
import { isPrototypeFolder, loadNodeTree } from '../utils/figmaCache'

/** 需求说明画板名称匹配规则（默认自动提取此类画板正文）。 */
const SPEC_FRAME_NAME_RE = /需求|说明|规范|文档|PRD|规则|备注|变更/i

/** 整次调用提取正文的总字符数护栏（单画板内永不半途截断）。 */
const MAX_TOTAL_TEXT_CHARS = 200_000

/** 容器类型集合：遍历这些直接子容器时在前后插入段落空行。 */
const PARAGRAPH_CONTAINER_TYPES = new Set(['FRAME', 'SECTION', 'GROUP'])

/** 注释条目（含关联节点位置）。 */
export interface AnnotationEntry {
  /** 注释原文。 */
  label: string
  /** 注释所在节点 id。 */
  nodeId: string
  /** 注释所在节点名。 */
  nodeName: string
  /** 注释所在节点类型。 */
  nodeType: string
  /** 绝对坐标（absoluteBoundingBox）。 */
  box?: { x: number; y: number; width: number; height: number }
  /** 从链接根节点到注释节点的父链（name 链，方便定位 UI 位置）。 */
  parentChain: string[]
}

/** 原型顶层画板清单条目。 */
export interface PrototypeFrameEntry {
  id: string
  name: string
  type: string
  textCount: number
  isSpecFrame: boolean
}

/** 原型画板正文提取结果（完整无截断）。 */
export interface TextBlockEntry {
  frameId: string
  frameName: string
  lines: string[]
  fullText: string
}

/** 设计稿结构摘要条目。 */
export interface FrameSummaryEntry {
  id: string
  name: string
  type: string
  box?: { x: number; y: number; width: number; height: number }
  /** 子树内节点类型统计。 */
  childTypes: Record<string, number>
  /** 子树内文本节点内容（前 20 条，快速预览文案）。 */
  texts: string[]
}

/** 分析出参（按 type 区分两种形态）。 */
export interface AnalyzeResult {
  fileKey: string
  nodeId: string
  /** 文件所在文件夹名。 */
  folderName: string
  /** 判定结果：原型 | 设计稿。 */
  type: 'prototype' | 'design'
  /** 根节点名（画布/页面名）。 */
  rootName: string
  /** 本次数据对应的文件版本号（缓存快照，TTL 内可信）。 */
  version: string
  /** 原型形态：注释清单；设计稿形态为空数组。 */
  annotations: AnnotationEntry[]
  /** 原型形态：顶层可见画板清单（缺省于设计稿形态）。 */
  prototypeFrames?: PrototypeFrameEntry[]
  /** 原型形态：提取到的画板正文（完整无截断；缺省于设计稿形态）。 */
  textBlocks?: TextBlockEntry[]
  /** 设计稿形态：画板摘要；原型形态为空数组。 */
  frames: FrameSummaryEntry[]
  /** 原型形态：需求变更说明 markdown 内容；设计稿形态缺省。 */
  summary?: string
}

/** 分析入参。 */
export interface AnalyzeOptions {
  url: string
  /** 原型模式下强制提取当前节点下全部可见画板的完整无截断文案。 */
  includeText?: boolean
}

/** 判断画板名称是否属于需求说明类画板。 */
export function isSpecFrameName(name: string): boolean {
  return SPEC_FRAME_NAME_RE.test(name)
}

/** 统计节点子树内可见且非空的 TEXT 节点数。 */
export function countVisibleTexts(node: Record<string, unknown>): number {
  if (node.visible === false) return 0
  let count = 0
  if (node.type === 'TEXT' && String(node.characters ?? '').trim()) count = 1
  for (const c of (node.children as Record<string, unknown>[] | undefined) ?? []) {
    count += countVisibleTexts(c)
  }
  return count
}

/**
 * 按 Figma 子节点自然顺序提取画板内全部可见非空 TEXT 文本（绝不截断）。
 * 在容器子节点（FRAME/SECTION/GROUP）前后插入空行以还原段落结构。
 */
export function extractFrameTextLines(frame: Record<string, unknown>): string[] {
  const lines: string[] = []
  const pushBlank = () => {
    if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('')
  }
  const walk = (node: Record<string, unknown>) => {
    if (node.visible === false) return
    if (node.type === 'TEXT') {
      const text = String(node.characters ?? '').trim()
      if (text) lines.push(text)
      return
    }
    const children = (node.children as Record<string, unknown>[] | undefined) ?? []
    for (const c of children) {
      const isContainer = PARAGRAPH_CONTAINER_TYPES.has(String(c.type ?? ''))
      const before = lines.length
      if (isContainer) pushBlank()
      walk(c)
      if (isContainer && lines.length > before) pushBlank()
    }
  }
  walk(frame)
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  while (lines.length > 0 && lines[0] === '') lines.shift()
  return lines
}

/** 列原型顶层可见画板（FRAME 或无可见子节点时只含自身），并返回对应原始节点数组。 */
export function listPrototypeFrames(root: Record<string, unknown>): {
  frames: PrototypeFrameEntry[]
  nodes: Record<string, unknown>[]
} {
  const children = ((root.children as Record<string, unknown>[] | undefined) ?? []).filter(
    (c) => c.visible !== false,
  )
  const nodes = root.type === 'FRAME' || children.length === 0 ? [root] : children
  const frames = nodes.map((n) => {
    const name = String(n.name ?? '')
    return {
      id: String(n.id),
      name,
      type: String(n.type ?? ''),
      textCount: countVisibleTexts(n),
      isSpecFrame: isSpecFrameName(name),
    }
  })
  return { frames, nodes }
}

/** 从根节点开始收集子树内全部 annotations（含父链与坐标；父链含根节点名，不重复）。 */
export function collectAnnotations(root: Record<string, unknown>): AnnotationEntry[] {
  const out: AnnotationEntry[] = []
  ;(function walk(node: Record<string, unknown>, chain: string[]) {
    const name = String(node.name ?? '')
    const chainNow = [...chain, name]
    const annotations = node.annotations as Array<{ label?: string }> | undefined
    if (Array.isArray(annotations)) {
      for (const a of annotations) {
        const label = String(a.label ?? '').trim()
        if (!label) continue
        const box = node.absoluteBoundingBox as
          { x: number; y: number; width: number; height: number } | undefined
        out.push({
          label,
          nodeId: String(node.id),
          nodeName: name,
          nodeType: String(node.type ?? ''),
          ...(box ? { box } : {}),
          parentChain: chainNow,
        })
      }
    }
    for (const c of (node.children as Record<string, unknown>[] | undefined) ?? []) {
      walk(c, chainNow)
    }
  })(root, [])
  return out
}

/** 生成原型需求说明 markdown（注释逐条附父链与坐标，附画板清单与无截断正文）。 */
function buildPrototypeSummary(
  url: string,
  rootName: string,
  folderName: string,
  annotations: AnnotationEntry[],
  prototypeFrames: PrototypeFrameEntry[],
  textBlocks: TextBlockEntry[],
  omittedFrames: PrototypeFrameEntry[],
): string {
  const sections: string[] = [
    `# 原型需求说明 — ${rootName}`,
    '',
    `来源：${url}`,
    `文件夹：${folderName}`,
    '',
    ...annotations.flatMap((a, i) => [
      `## ${i + 1}. ${a.parentChain.join(' / ')}`,
      `- 节点：${a.nodeName}（${a.nodeType}，id=${a.nodeId}${a.box ? `，@(${Math.round(a.box.x)},${Math.round(a.box.y)}) ${Math.round(a.box.width)}×${Math.round(a.box.height)}` : ''}）`,
      '',
      a.label,
      '',
    ]),
  ]

  if (prototypeFrames.length > 1) {
    sections.push(
      '## 画板清单',
      '',
      ...prototypeFrames.map(
        (f) =>
          `- ${f.name}（${f.type}，id=${f.id}，文案=${f.textCount}${f.isSpecFrame ? '，需求说明画板' : ''}）`,
      ),
      '',
    )
  }

  if (textBlocks.length > 0) {
    sections.push(
      '## 画板正文',
      '',
      ...textBlocks.flatMap((b) => [`### ${b.frameName}（id=${b.frameId}）`, '', b.fullText, '']),
    )
  }

  if (omittedFrames.length > 0) {
    const omittedList = omittedFrames.map((f) => `${f.name}（id=${f.id}）`).join('、')
    sections.push(
      `> 提示：已达单次正文总长度上限（${MAX_TOTAL_TEXT_CHARS} 字符），以下画板未展开，请按 node-id 单独调用 figma_analyze：${omittedList}`,
      '',
    )
  }

  return sections.join('\n')
}

/** 选出需要提取正文的原型画板下标，并按总字符上限切分（单画板内永不半途截断）。 */
function selectTextBlocks(
  root: Record<string, unknown>,
  prototypeFrames: PrototypeFrameEntry[],
  topNodes: Record<string, unknown>[],
  annotations: AnnotationEntry[],
  includeText: boolean,
): { textBlocks: TextBlockEntry[]; omittedFrames: PrototypeFrameEntry[] } {
  const indexes: number[] = []
  if (includeText) {
    prototypeFrames.forEach((f, i) => {
      if (f.textCount > 0) indexes.push(i)
    })
  } else if (root.type === 'FRAME') {
    if (prototypeFrames[0] && prototypeFrames[0].textCount > 0) indexes.push(0)
  } else {
    prototypeFrames.forEach((f, i) => {
      if (f.isSpecFrame && f.textCount > 0) indexes.push(i)
    })
    if (indexes.length === 0 && annotations.length === 0) {
      const nonEmpty = prototypeFrames.map((f, i) => ({ f, i })).filter(({ f }) => f.textCount > 0)
      if (nonEmpty.length <= 3) {
        for (const { i } of nonEmpty) indexes.push(i)
      }
    }
  }

  const textBlocks: TextBlockEntry[] = []
  const omittedFrames: PrototypeFrameEntry[] = []
  let totalChars = 0
  let stopped = false

  for (const idx of indexes) {
    const frame = prototypeFrames[idx]!
    const node = topNodes[idx]!
    if (stopped) {
      omittedFrames.push(frame)
      continue
    }
    const lines = extractFrameTextLines(node)
    if (lines.length === 0) continue
    const fullText = lines.join('\n')
    if (textBlocks.length > 0 && totalChars + fullText.length > MAX_TOTAL_TEXT_CHARS) {
      stopped = true
      omittedFrames.push(frame)
      continue
    }
    totalChars += fullText.length
    textBlocks.push({
      frameId: frame.id,
      frameName: frame.name,
      lines,
      fullText,
    })
  }

  return { textBlocks, omittedFrames }
}

/** 生成子节点类型统计与文本预览。 */
export function summarizeFrame(node: Record<string, unknown>): FrameSummaryEntry {
  const box = node.absoluteBoundingBox as
    { x: number; y: number; width: number; height: number } | undefined
  const childTypes: Record<string, number> = {}
  const texts: string[] = []
  ;(function walk(n: Record<string, unknown>, depth: number) {
    const type = String(n.type ?? '')
    if (n !== node) childTypes[type] = (childTypes[type] ?? 0) + 1
    if (type === 'TEXT') {
      const chars = String(n.characters ?? '').trim()
      if (chars && texts.length < 20) texts.push(chars)
    }
    if (depth > 8) return
    for (const c of (n.children as Record<string, unknown>[] | undefined) ?? []) walk(c, depth + 1)
  })(node, 0)
  return {
    id: String(node.id),
    name: String(node.name ?? ''),
    type: String(node.type ?? ''),
    ...(box ? { box } : {}),
    childTypes,
    texts,
  }
}

/** 列顶层画板：FRAME 单节点只含自身，否则列可见直接子节点。 */
export function listFrameSummaries(root: Record<string, unknown>): FrameSummaryEntry[] {
  const children = (root.children as Record<string, unknown>[] | undefined) ?? []
  if (root.type === 'FRAME' || children.length === 0) return [summarizeFrame(root)]
  return children.filter((c) => c.visible !== false).map(summarizeFrame)
}

/**
 * 分析 Figma 链接：按 folder_name 自动路由原型/设计稿两种产出，结果直接返回不落盘。
 * @param opts url
 * @param fetcher 请求函数（默认真实 Figma API，测试注入用）
 */
export async function figmaAnalyze(
  opts: AnalyzeOptions,
  fetcher: typeof request = request,
): Promise<AnalyzeResult> {
  if (!opts.url) throw new Error('缺少参数：必须传入 Figma URL')
  const { fileKey, nodeId } = parseFigmaUrl(opts.url)
  const { tree, folderName, version } = await loadNodeTree(fileKey, nodeId, fetcher)
  if (!tree.document) throw new Error('未找到目标节点')

  const rootName = String(tree.document.name ?? '')

  if (isPrototypeFolder(folderName)) {
    // ── 原型：annotations + 画板清单 + 无截断画板正文 ──
    const annotations = collectAnnotations(tree.document)
    const { frames: prototypeFrames, nodes: topNodes } = listPrototypeFrames(tree.document)
    const { textBlocks, omittedFrames } = selectTextBlocks(
      tree.document,
      prototypeFrames,
      topNodes,
      annotations,
      Boolean(opts.includeText),
    )
    return {
      fileKey,
      nodeId,
      folderName,
      type: 'prototype',
      rootName,
      version,
      annotations,
      prototypeFrames,
      textBlocks,
      frames: [],
      summary: buildPrototypeSummary(
        opts.url,
        rootName,
        folderName,
        annotations,
        prototypeFrames,
        textBlocks,
        omittedFrames,
      ),
    }
  }

  // ── 设计稿：画板清单 + 结构摘要 ──
  const frames = listFrameSummaries(tree.document)
  return {
    fileKey,
    nodeId,
    folderName,
    type: 'design',
    rootName,
    version,
    annotations: [],
    frames,
  }
}
