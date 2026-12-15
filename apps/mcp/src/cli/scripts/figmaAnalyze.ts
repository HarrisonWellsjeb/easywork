#!/usr/bin/env node
/**
 * figmaAnalyze — Figma 链接分析（原型 / 设计稿两个入口，硬校验互斥）。
 *
 * figmaPrototypeAnalyze：原型链接专用 — 提取链接节点子树内全部 Dev Mode 注释
 *   （annotations[].label）及关联节点位置（id / 绝对坐标 / 父链），产出需求说明素材。
 * figmaDesignAnalyze：设计稿链接专用 — 提取链接节点的画板清单与结构摘要，
 *   用于转码前的结构确认。
 *
 * 两者共用缓存层（figmaCache）并硬校验 folder_name：原型工具只接受「原型」文件夹，
 * 设计稿工具只接受非原型文件夹，用错直接报错并指向另一个工具。
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { request } from '@easywork/figma'
import { isPrototypeFolder, loadNodeTree, normalizeNodeIdDash } from '../utils/figmaCache'
import { resolveProjectRoot } from '../utils/projectRoot'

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

/** 原型分析出参。 */
export interface PrototypeAnalyzeResult {
  fileKey: string
  nodeId: string
  /** 文件所在文件夹名。 */
  folderName: string
  /** 根节点名（画布/页面名）。 */
  rootName: string
  /** 注释清单（子树内全部）。 */
  annotations: AnnotationEntry[]
  /** 注释文件落盘路径。 */
  annotationsFile: string
  /** 需求说明（人可读）落盘路径。 */
  summaryFile: string
}

/** 设计稿结构摘要条目。 */
export interface FrameSummaryEntry {
  id: string
  name: string
  type: string
  box?: { x: number; y: number; width: number; height: number }
  /** 直接子节点类型统计。 */
  childTypes: Record<string, number>
  /** 子树内文本节点内容（前 20 条，快速预览文案）。 */
  texts: string[]
}

/** 设计稿分析出参。 */
export interface DesignAnalyzeResult {
  fileKey: string
  nodeId: string
  folderName: string
  rootName: string
  /** 顶层画板/子节点摘要。 */
  frames: FrameSummaryEntry[]
  /** 摘要落盘路径。 */
  summaryFile: string
}

/** 分析工具入参。 */
export interface AnalyzeOptions {
  url: string
}

/** 校验并统一抛错指引。 */
function ensureFolderMatch(folderName: string, expect: 'prototype' | 'design'): void {
  const proto = isPrototypeFolder(folderName)
  if (expect === 'prototype' && !proto) {
    throw new Error(
      `该文件所在文件夹为「${folderName}」，不是原型文件夹。请改用 figma_design_analyze 分析设计稿链接。`,
    )
  }
  if (expect === 'design' && proto) {
    throw new Error(
      `该文件所在文件夹为「${folderName}」，属于原型。请改用 figma_prototype_analyze 提取需求注释；转代码请提供设计稿链接后用 figma_to_code。`,
    )
  }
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
 * 原型分析：提取链接节点子树内全部 Dev Mode 注释，落盘 prototype/。
 * @param opts url
 * @param fetcher 请求函数（默认真实 Figma API，测试注入用）
 * @throws folder_name 非原型时抛错（指向 figma_design_analyze）
 */
export async function figmaPrototypeAnalyze(
  opts: AnalyzeOptions,
  fetcher: typeof request = request,
): Promise<PrototypeAnalyzeResult> {
  if (!opts.url) throw new Error('缺少参数：必须传入 Figma URL')
  const { parseFigmaUrl } = await import('./figmaToCode')
  const { fileKey, nodeId } = parseFigmaUrl(opts.url)
  const { tree, folderName } = await loadNodeTree(fileKey, nodeId, fetcher)
  if (!tree.document) throw new Error('未找到目标节点')
  ensureFolderMatch(folderName, 'prototype')

  const annotations = collectAnnotations(tree.document)
  const rootName = String(tree.document.name ?? '')

  const baseDir = resolve(
    resolveProjectRoot(),
    '.yunqudev',
    'figma',
    fileKey,
    normalizeNodeIdDash(nodeId),
    'prototype',
  )
  mkdirSync(baseDir, { recursive: true })
  const annotationsFile = resolve(baseDir, 'annotations.json')
  writeFileSync(
    annotationsFile,
    JSON.stringify({ folderName, rootName, annotations }, null, 2) + '\n',
    'utf8',
  )

  const summaryLines = [
    `# 原型需求说明 — ${rootName}`,
    '',
    `来源：${opts.url}`,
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
  const summaryFile = resolve(baseDir, 'summary.md')
  writeFileSync(summaryFile, summaryLines.join('\n'), 'utf8')

  return {
    fileKey,
    nodeId,
    folderName,
    rootName,
    annotations,
    annotationsFile,
    summaryFile,
  }
}

/**
 * 设计稿分析：画板清单 + 结构摘要，落盘 design/。
 * @param opts url
 * @param fetcher 请求函数（默认真实 Figma API，测试注入用）
 * @throws folder_name 为原型时抛错（指向 figma_prototype_analyze）
 */
export async function figmaDesignAnalyze(
  opts: AnalyzeOptions,
  fetcher: typeof request = request,
): Promise<DesignAnalyzeResult> {
  if (!opts.url) throw new Error('缺少参数：必须传入 Figma URL')
  const { parseFigmaUrl } = await import('./figmaToCode')
  const { fileKey, nodeId } = parseFigmaUrl(opts.url)
  const { tree, folderName } = await loadNodeTree(fileKey, nodeId, fetcher)
  if (!tree.document) throw new Error('未找到目标节点')
  ensureFolderMatch(folderName, 'design')

  const frames = listFrameSummaries(tree.document)
  const rootName = String(tree.document.name ?? '')

  const baseDir = resolve(
    resolveProjectRoot(),
    '.yunqudev',
    'figma',
    fileKey,
    normalizeNodeIdDash(nodeId),
    'design',
  )
  mkdirSync(baseDir, { recursive: true })
  const summaryFile = resolve(baseDir, 'summary.json')
  writeFileSync(
    summaryFile,
    JSON.stringify({ folderName, rootName, frames }, null, 2) + '\n',
    'utf8',
  )

  return { fileKey, nodeId, folderName, rootName, frames, summaryFile }
}
