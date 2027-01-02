import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import type { request } from '@easywork/figma'
import { collectAnnotations, figmaAnalyze, listFrameSummaries } from './figmaAnalyze'
import { join } from 'node:path'
import { readFileMetaCache } from '../utils/figmaCache'

type FigmaRequestFn = typeof request

/** 构造临时项目根（YQ_PROJECT_ROOT），返回还原函数。 */
function withProjectRoot(): () => void {
  const root = mkdtempSync(join(tmpdir(), 'figma-analyze-'))
  mkdirSync(join(root, '.git'), { recursive: true })
  const prev = process.env.YQ_PROJECT_ROOT
  process.env.YQ_PROJECT_ROOT = root
  return () => {
    if (prev === undefined) delete process.env.YQ_PROJECT_ROOT
    else process.env.YQ_PROJECT_ROOT = prev
    rmSync(root, { recursive: true, force: true })
  }
}

/** 构造 fetcher：/nodes 返回画布树，/meta 返回指定 folder_name。 */
function makeFetcher(folderName: string, canvas: Record<string, unknown>): FigmaRequestFn {
  return (async (path: string) => {
    if (path.includes('/meta')) return { file: { folder_name: folderName } }
    return {
      version: 'v1',
      lastModified: '2026-01-01T00:00:00Z',
      nodes: { '10:20': { document: canvas } },
    }
  }) as unknown as FigmaRequestFn
}

const PROTO_CANVAS = {
  id: '10:20',
  name: '原型画布',
  type: 'CANVAS',
  children: [
    {
      id: 'page1',
      name: '资产详情 - 元数据管理',
      type: 'FRAME',
      absoluteBoundingBox: { x: 100, y: 200, width: 800, height: 600 },
      annotations: [{ label: '删除数据库账号的筛选框，删除列表中数据库账号列' }, { label: '' }],
      children: [
        {
          id: 'row1',
          name: 'Table Row',
          type: 'FRAME',
          annotations: [{ label: '删除操作中"隐藏"功能。该功能由权限配置承担' }],
        },
      ],
    },
  ],
}

test('collectAnnotations 提取子树全部非空注释，附父链与坐标', () => {
  const out = collectAnnotations(PROTO_CANVAS)
  assert.equal(out.length, 2)
  assert.equal(out[0]!.label, '删除数据库账号的筛选框，删除列表中数据库账号列')
  assert.deepEqual(out[0]!.parentChain, ['原型画布', '资产详情 - 元数据管理'])
  assert.equal(out[0]!.nodeId, 'page1')
  assert.equal(out[0]!.box?.x, 100)
  assert.equal(out[1]!.nodeName, 'Table Row')
})

test('figmaAnalyze 原型链接：type=prototype，annotations + summary 说明直接返回', async () => {
  const restore = withProjectRoot()
  try {
    const fetcher = makeFetcher('QueryX-原型', PROTO_CANVAS)
    const r = await figmaAnalyze(
      { url: 'https://www.figma.com/design/fileP/P?node-id=10-20' },
      fetcher,
    )
    assert.equal(r.type, 'prototype')
    assert.equal(r.folderName, 'QueryX-原型')
    assert.equal(r.annotations.length, 2)
    assert.deepEqual(r.frames, [])
    assert.equal('artifacts' in r, false)
    assert.match(r.summary!, /# 原型需求说明 — 原型画布/)
    assert.match(r.summary!, /删除数据库账号的筛选框/)
    assert.match(r.summary!, /权限配置承担/)
    assert.match(r.summary!, /来源：https:\/\/www\.figma\.com\/design\/fileP/)
  } finally {
    restore()
  }
})

test('figmaAnalyze 设计稿链接：type=design，画板摘要直接返回', async () => {
  const restore = withProjectRoot()
  try {
    const canvas = {
      id: '10:20',
      name: '设计画布',
      type: 'CANVAS',
      children: [
        {
          id: 'f1',
          name: 'List View',
          type: 'FRAME',
          absoluteBoundingBox: { x: 0, y: 0, width: 100, height: 100 },
          children: [
            { id: 't1', type: 'TEXT', characters: '数据治理概览' },
            { id: 'r1', type: 'RECTANGLE' },
          ],
        },
        { id: 'shot', name: '截图', type: 'RECTANGLE', visible: false },
      ],
    }
    const r = await figmaAnalyze(
      { url: 'https://www.figma.com/design/fileD/P?node-id=10-20' },
      makeFetcher('QueryX-设计稿', canvas),
    )
    assert.equal(r.type, 'design')
    assert.equal(r.folderName, 'QueryX-设计稿')
    assert.equal(r.frames.length, 1) // 不可见 RECTANGLE 被过滤
    assert.deepEqual(r.annotations, [])
    assert.equal(r.frames[0]!.name, 'List View')
    assert.equal(r.frames[0]!.childTypes['TEXT'], 1)
    assert.deepEqual(r.frames[0]!.texts, ['数据治理概览'])
    assert.equal('artifacts' in r, false)
    assert.equal(r.summary, undefined)
    assert.equal(readFileMetaCache('fileD')?.folderName, 'QueryX-设计稿')
  } finally {
    restore()
  }
})

test('listFrameSummaries：FRAME 根节点只含自身', () => {
  const frame = { id: 'f9', name: '单画板', type: 'FRAME', children: [{ id: 't', type: 'TEXT' }] }
  const out = listFrameSummaries(frame)
  assert.equal(out.length, 1)
  assert.equal(out[0]!.id, 'f9')
})

test('figmaAnalyze 原型单画板：无 annotations 时完整提取正文、跳过不可见节点、保留段落分隔', async () => {
  const restore = withProjectRoot()
  try {
    const longRule =
      'SKILL.md 须包含有效的 name 和 description。发布框显示基础版本，默认以技能别名和时间生成版本名称。名称必填，限 1–100 字，同一技能内不可重复。备注选填，最多 500 字，确认发布后立即生效且最多保留 10 个版本。'
    const specFrame = {
      id: '10:20',
      name: '需求说明 / 技能详情',
      type: 'FRAME',
      children: [
        { id: 't-title', type: 'TEXT', characters: '技能详情与版本历史' },
        {
          id: 'sec-1',
          type: 'FRAME',
          name: '01.01',
          children: [
            { id: 't-1', type: 'TEXT', characters: '01.01 当前生效版本' },
            { id: 't-2', type: 'TEXT', characters: longRule },
          ],
        },
        {
          id: 'sec-hidden',
          type: 'FRAME',
          visible: false,
          children: [{ id: 't-hidden', type: 'TEXT', characters: '不应出现的隐藏草稿' }],
        },
        {
          id: 'sec-2',
          type: 'FRAME',
          name: '01.02',
          children: [
            { id: 't-3', type: 'TEXT', characters: '01.02 预览与源码' },
            { id: 't-4', type: 'TEXT', visible: false, characters: '隐藏的单条文本' },
          ],
        },
      ],
    }
    const r = await figmaAnalyze(
      { url: 'https://www.figma.com/design/fileSpec/P?node-id=10-20' },
      makeFetcher('QueryX-原型', specFrame),
    )
    assert.equal(r.type, 'prototype')
    assert.equal(r.annotations.length, 0)
    assert.equal(r.prototypeFrames?.length, 1)
    assert.equal(r.prototypeFrames?.[0]?.textCount, 4)
    assert.equal(r.prototypeFrames?.[0]?.isSpecFrame, true)
    assert.equal(r.textBlocks?.length, 1)
    const block = r.textBlocks![0]!
    assert.equal(block.frameId, '10:20')
    assert.ok(block.fullText.includes(longRule))
    assert.ok(!block.fullText.includes('不应出现的隐藏草稿'))
    assert.ok(!block.fullText.includes('隐藏的单条文本'))
    assert.ok(block.lines.includes(''))
    assert.match(r.summary!, /## 画板正文/)
    assert.ok(r.summary!.includes(longRule))
  } finally {
    restore()
  }
})

test('figmaAnalyze 原型 CANVAS 混合页：默认保留 annotations 且仅提取需求说明画板，includeText=true 全提取', async () => {
  const restore = withProjectRoot()
  try {
    const mixedCanvas = {
      id: '10:20',
      name: '[OYUZ-435] 治理概览',
      type: 'CANVAS',
      children: [
        {
          id: 'ui-1',
          name: '治理概览主页面',
          type: 'FRAME',
          annotations: [{ label: '统计关系型数据库数量' }],
          children: [{ id: 'ui-t1', type: 'TEXT', characters: '页面按钮文案' }],
        },
        {
          id: 'spec-1',
          name: '治理概览 需求说明',
          type: 'FRAME',
          children: [{ id: 'sp-t1', type: 'TEXT', characters: '分类分级完成率口径说明' }],
        },
        {
          id: 'ui-2',
          name: '弹窗示例',
          type: 'FRAME',
          children: [{ id: 'ui-t2', type: 'TEXT', characters: '确定删除吗？' }],
        },
      ],
    }
    const fetcher = makeFetcher('QueryX-原型', mixedCanvas)
    const def = await figmaAnalyze(
      { url: 'https://www.figma.com/design/fileMix/P?node-id=10-20' },
      fetcher,
    )
    assert.equal(def.annotations.length, 1)
    assert.equal(def.prototypeFrames?.length, 3)
    assert.deepEqual(
      def.textBlocks?.map((b) => b.frameId),
      ['spec-1'],
    )
    assert.match(def.summary!, /## 画板清单/)
    assert.match(def.summary!, /分类分级完成率口径说明/)
    assert.doesNotMatch(def.summary!, /页面按钮文案/)

    const all = await figmaAnalyze(
      { url: 'https://www.figma.com/design/fileMix/P?node-id=10-20', includeText: true },
      fetcher,
    )
    assert.deepEqual(
      all.textBlocks?.map((b) => b.frameId),
      ['ui-1', 'spec-1', 'ui-2'],
    )
    assert.match(all.summary!, /页面按钮文案/)
    assert.match(all.summary!, /确定删除吗？/)
  } finally {
    restore()
  }
})

test('figmaAnalyze 原型轻量 CANVAS：无 annotations 且无说明画板命中但 ≤3 个画板时自动提取正文', async () => {
  const restore = withProjectRoot()
  try {
    const lightCanvas = {
      id: '10:20',
      name: '轻量模块',
      type: 'CANVAS',
      children: [
        {
          id: 'a1',
          name: '状态一',
          type: 'FRAME',
          children: [{ id: 't1', type: 'TEXT', characters: '空态文案提示' }],
        },
        {
          id: 'a2',
          name: '状态二',
          type: 'FRAME',
          children: [{ id: 't2', type: 'TEXT', characters: '加载失败重试' }],
        },
      ],
    }
    const r = await figmaAnalyze(
      { url: 'https://www.figma.com/design/fileLight/P?node-id=10-20' },
      makeFetcher('QueryX-原型', lightCanvas),
    )
    assert.deepEqual(
      r.textBlocks?.map((b) => b.frameId),
      ['a1', 'a2'],
    )
    assert.match(r.summary!, /空态文案提示/)
    assert.match(r.summary!, /加载失败重试/)
  } finally {
    restore()
  }
})
