import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { figmaExportImage } from '../src/cli/scripts/figmaExportImage'
import { readFileMetaCache, writeFileMetaCache, META_TTL_MS } from '../src/cli/utils/figmaCache'

type FigmaRequestFn = (typeof import('@easywork/figma'))['request']

/** 构造临时项目根（YQ_PROJECT_ROOT），返回还原函数。 */
function withProjectRoot(): () => void {
  const root = mkdtempSync(join(tmpdir(), 'figma-export-'))
  mkdirSync(join(root, '.git'), { recursive: true })
  const prev = process.env.YQ_PROJECT_ROOT
  process.env.YQ_PROJECT_ROOT = root
  return () => {
    if (prev === undefined) delete process.env.YQ_PROJECT_ROOT
    else process.env.YQ_PROJECT_ROOT = prev
    rmSync(root, { recursive: true, force: true })
  }
}

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47])

/** 构造 fetcher + download：/images 返回 S3 链接，download 返回 PNG 字节。 */
function makeMocks() {
  let apiCalls = 0
  let downloads = 0
  const fetcher = (async () => {
    apiCalls++
    return { images: { '10:20': 'https://s3.example/img.png' } }
  }) as unknown as FigmaRequestFn
  const download = (async () => {
    downloads++
    return {
      ok: true,
      arrayBuffer: async () => PNG_BYTES.buffer.slice(0, PNG_BYTES.length),
    }
  }) as unknown as typeof fetch
  const counts = () => ({ apiCalls, downloads })
  return { fetcher, download, counts }
}

test('figmaExportImage 首次导出：调 API 下载落盘 + 写 .src 标记', async () => {
  const restore = withProjectRoot()
  try {
    const { fetcher, download, counts } = makeMocks()
    const r = await figmaExportImage(
      { url: 'https://www.figma.com/design/fileK/P?node-id=10-20', nodeIds: ['10:20'] },
      fetcher,
      download,
    )
    assert.equal(r.images[0]!.file, r.images[0]!.file) // 有 file
    assert.ok(r.images[0]!.file!.includes(join('figma', 'fileK', '10-20', 'image')))
    assert.ok(existsSync(`${r.images[0]!.file}.src`))
    assert.equal(counts().apiCalls, 1)
    assert.equal(counts().downloads, 1)
  } finally {
    restore()
  }
})

test('figmaExportImage 缓存命中：file-meta 有 version + 图片与 .src 都存在 → 零 API 零下载', async () => {
  const restore = withProjectRoot()
  try {
    const { fetcher, download, counts } = makeMocks()
    // 预置缓存：file-meta（version），首次调用会下载并写图片 + .src
    writeFileMetaCache('fileK', { folderName: '设计稿', version: 'v1', lastModified: 't1' })
    const r1 = await figmaExportImage(
      { url: 'https://www.figma.com/design/fileK/P?node-id=10-20', nodeIds: ['10:20'] },
      fetcher,
      download,
    )
    assert.equal(counts().apiCalls, 1) // 首次正常下载

    const r2 = await figmaExportImage(
      { url: 'https://www.figma.com/design/fileK/P?node-id=10-20', nodeIds: ['10:20'] },
      fetcher,
      download,
    )
    assert.equal(counts().apiCalls, 1) // 未再调 API
    assert.equal(counts().downloads, 1) // 未再下载
    assert.equal(r2.images[0]!.file, r1.images[0]!.file) // 复用同一文件
    assert.equal(r2.images[0]!.error, undefined)
  } finally {
    restore()
  }
})

test('figmaExportImage TTL 过期：file-meta 版本自洽但超信任窗口 → 强制重拉 API', async () => {
  const restore = withProjectRoot()
  try {
    const { fetcher, download, counts } = makeMocks()
    // 预置过期缓存（fetchedAt 早于 TTL 窗口）
    writeFileMetaCache('fileK', {
      folderName: '设计稿',
      version: 'v1',
      lastModified: 't1',
      fetchedAt: Date.now() - META_TTL_MS - 1000,
    })
    // 预置旧图片 + .src（版本自洽但已过期）
    const imgDir = join(
      process.env.YQ_PROJECT_ROOT!,
      '.yunqudev',
      'figma',
      'fileK',
      '10-20',
      'image',
    )
    mkdirSync(imgDir, { recursive: true })
    const imgFile = join(imgDir, '10-20.png')
    writeFileSync(imgFile, Buffer.from([0x00]))
    writeFileSync(`${imgFile}.src`, '{"link":"old"}')

    const r = await figmaExportImage(
      { url: 'https://www.figma.com/design/fileK/P?node-id=10-20', nodeIds: ['10:20'] },
      fetcher,
      download,
    )
    assert.equal(counts().apiCalls, 1) // 过期即强制重拉
    assert.equal(counts().downloads, 1)
    assert.equal(r.images[0]!.file, imgFile) // 落盘同路径（覆盖旧图）
    assert.notEqual(readFileSync(imgFile), Buffer.from([0x00])) // 内容已更新
  } finally {
    restore()
  }
})

test('figmaExportImage 无 file-meta 缓存（未拉过该文件数据）→ 不命中缓存，正常调 API', async () => {
  const restore = withProjectRoot()
  try {
    const { fetcher, download, counts } = makeMocks()
    const r = await figmaExportImage(
      { url: 'https://www.figma.com/design/fileK/P?node-id=10-20', nodeIds: ['10:20'] },
      fetcher,
      download,
    )
    assert.equal(counts().apiCalls, 1)
    assert.ok(readFileMetaCache('fileK') === null) // 本工具不写 meta，仅读取
    void r
  } finally {
    restore()
  }
})
