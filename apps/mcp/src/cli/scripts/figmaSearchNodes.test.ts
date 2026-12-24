import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FigmaApiError, type request } from '@easywork/figma'
import { extractFileKey, figmaSearchNodes } from './figmaSearchNodes'

type FigmaRequestFn = typeof request

const FILE_KEY = 'KEYaaaa1111aaaa1111aa1'

/** 构造临时项目根（YQ_PROJECT_ROOT），返回还原函数。 */
function withProjectRoot(): () => void {
  const root = mkdtempSync(join(tmpdir(), 'figma-searchnodes-'))
  mkdirSync(join(root, '.git'), { recursive: true })
  const prev = process.env.YQ_PROJECT_ROOT
  process.env.YQ_PROJECT_ROOT = root
  return () => {
    if (prev === undefined) delete process.env.YQ_PROJECT_ROOT
    else process.env.YQ_PROJECT_ROOT = prev
    rmSync(root, { recursive: true, force: true })
  }
}

/** 样例文件树：1 页面，2 画板（其一含 TEXT），1 组件。 */
const FILE_RESPONSE = {
  name: '新 QueryX v6.1.0',
  version: 'v1',
  lastModified: '2026-12-24T08:00:00Z',
  document: {
    id: '0:0',
    type: 'DOCUMENT',
    name: '新 QueryX v6.1.0',
    children: [
      {
        id: '1033:56310',
        type: 'CANVAS',
        name: '[OYUZ-435] 数据治理 - 资产台账（视觉）',
        children: [
          {
            id: '1164:28723',
            type: 'FRAME',
            name: '数据治理-资产台账',
            children: [
              { id: '1164:30001', type: 'TEXT', name: '标题', characters: '已识别字段统计' },
            ],
          },
          { id: '3201:87356', type: 'FRAME', name: '数据治理-资产台账-空状态' },
          { id: '59:1', type: 'COMPONENT', name: 'Button/登录' },
        ],
      },
    ],
  },
}

/** mock fetcher：/meta 返回 folder_name，其余按 /files/:key 返回样例树。 */
function makeFetcher(calls: string[] = []): FigmaRequestFn {
  return (async (path: string) => {
    calls.push(path)
    if (path.endsWith('/meta')) return { file: { folder_name: '设计稿' } }
    if (path === `/files/${FILE_KEY}`) return FILE_RESPONSE
    throw new Error(`意外的请求路径：${path}`)
  }) as unknown as FigmaRequestFn
}

test('extractFileKey：design/proto URL / 裸 fileKey / 非法输入', () => {
  assert.equal(
    extractFileKey('https://www.figma.com/design/KEYaaaa1111aaaa1111aa1/新-QueryX?m=dev'),
    FILE_KEY,
  )
  assert.equal(extractFileKey(`https://www.figma.com/proto/${FILE_KEY}/x`), FILE_KEY)
  assert.equal(extractFileKey(FILE_KEY), FILE_KEY)
  assert.throws(() => extractFileKey('https://www.figma.com/files/team/123/x'), /无法从输入提取/)
})

test('按名称关键词命中页面与画板，返回面包屑与直链', async () => {
  const restore = withProjectRoot()
  try {
    const r = await figmaSearchNodes(
      { url: `https://www.figma.com/design/${FILE_KEY}/x`, keywords: ['台账'] },
      makeFetcher(),
    )
    assert.equal(r.fileKey, FILE_KEY)
    assert.equal(r.fileName, '新 QueryX v6.1.0')
    assert.equal(r.folderName, '设计稿')
    // 页面名 + 2 个画板名，共 3 处命中
    assert.equal(r.matchCount, 3)
    const [page, frame] = r.matches
    assert.equal(page!.id, '1033:56310')
    assert.equal(page!.type, 'CANVAS')
    assert.equal(page!.page, '[OYUZ-435] 数据治理 - 资产台账（视觉）')
    assert.equal(frame!.id, '1164:28723')
    assert.equal(
      frame!.url,
      `https://www.figma.com/design/${FILE_KEY}/${encodeURIComponent('新 QueryX v6.1.0')}?node-id=1164-28723`,
    )
  } finally {
    restore()
  }
})

test('TEXT 文本命中附片段；types 白名单过滤', async () => {
  const restore = withProjectRoot()
  try {
    const r = await figmaSearchNodes(
      { fileKey: FILE_KEY, keywords: ['已识别'], types: ['TEXT'] },
      makeFetcher(),
    )
    assert.equal(r.matchCount, 1)
    assert.equal(r.matches[0]!.id, '1164:30001')
    assert.equal(r.matches[0]!.text, '已识别字段统计')

    const rAll = await figmaSearchNodes(
      { fileKey: FILE_KEY, keywords: ['台账'], types: ['FRAME'] },
      makeFetcher(),
    )
    assert.equal(rAll.matchCount, 2)
    assert.ok(rAll.matches.every((m) => m.type === 'FRAME'))
  } finally {
    restore()
  }
})

test('limit 截断 matches 但 matchCount 记全量；二次调用命中树缓存零请求', async () => {
  const restore = withProjectRoot()
  try {
    const r = await figmaSearchNodes(
      { fileKey: FILE_KEY, keywords: ['台账'], limit: 1 },
      makeFetcher(),
    )
    assert.equal(r.matchCount, 3)
    assert.equal(r.matches.length, 1)

    const calls2: string[] = []
    await figmaSearchNodes({ fileKey: FILE_KEY, keywords: ['空状态'] }, makeFetcher(calls2))
    assert.equal(calls2.length, 0)
  } finally {
    restore()
  }
})

test('超大文件降级 depth=2 名称索引：namesOnly 标记且 fileName 取顶层 name', async () => {
  const restore = withProjectRoot()
  try {
    const fetcher = (async (path: string, opts?: { query?: Record<string, unknown> }) => {
      if (path.endsWith('/meta')) return { file: { folder_name: '设计稿' } }
      if (path === `/files/${FILE_KEY}` && opts?.query?.depth === 2) {
        return {
          ...FILE_RESPONSE,
          document: {
            ...FILE_RESPONSE.document,
            children: FILE_RESPONSE.document.children.map((p) => ({
              ...p,
              children: p.children!.map((f) => ({ ...f, children: undefined })),
            })),
          },
        }
      }
      if (path === `/files/${FILE_KEY}`) {
        throw new FigmaApiError(400, 'Bad Request', path, 'Request too large. If applicable...')
      }
      throw new Error(`意外的请求路径：${path}`)
    }) as unknown as FigmaRequestFn

    const r = await figmaSearchNodes({ fileKey: FILE_KEY, keywords: ['台账'] }, fetcher)
    assert.equal(r.namesOnly, true)
    assert.equal(r.fileName, '新 QueryX v6.1.0')
    // 名称层命中：页面 + 2 画板（画板无子树，TEXT 不参与）
    assert.equal(r.matchCount, 3)
    assert.ok(r.matches.every((m) => m.type !== 'TEXT'))
  } finally {
    restore()
  }
})

test('url 与 fileKey 均缺 / keywords 为空时报错', async () => {
  const restore = withProjectRoot()
  try {
    await assert.rejects(figmaSearchNodes({ keywords: ['x'] }, makeFetcher()), /二选一/)
    await assert.rejects(
      figmaSearchNodes({ fileKey: FILE_KEY, keywords: [] }, makeFetcher()),
      /keywords 不能为空/,
    )
  } finally {
    restore()
  }
})
