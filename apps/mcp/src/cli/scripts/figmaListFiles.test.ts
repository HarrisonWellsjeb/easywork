import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { request } from '@easywork/figma'
import { figmaListFiles, parseTeamId } from './figmaListFiles'
import { figmaRootDir } from '../utils/figmaCache'

type FigmaRequestFn = typeof request

/** 构造临时项目根（YQ_PROJECT_ROOT），返回还原函数。 */
function withProjectRoot(): () => void {
  const root = mkdtempSync(join(tmpdir(), 'figma-listfiles-'))
  mkdirSync(join(root, '.git'), { recursive: true })
  const prev = process.env.YQ_PROJECT_ROOT
  process.env.YQ_PROJECT_ROOT = root
  return () => {
    if (prev === undefined) delete process.env.YQ_PROJECT_ROOT
    else process.env.YQ_PROJECT_ROOT = prev
    rmSync(root, { recursive: true, force: true })
  }
}

/** 构造临时 EASYWORK_HOME（登录态 teamId），返回还原函数。 */
function withLoginTeamId(teamId: string): () => void {
  const home = mkdtempSync(join(tmpdir(), 'figma-home-'))
  writeFileSync(join(home, 'user-token.json'), JSON.stringify({ figma: { teamId } }), 'utf8')
  const prev = process.env.EASYWORK_HOME
  process.env.EASYWORK_HOME = home
  return () => {
    if (prev === undefined) delete process.env.EASYWORK_HOME
    else process.env.EASYWORK_HOME = prev
    rmSync(home, { recursive: true, force: true })
  }
}

/** mock fetcher：team 顶层 1 目录 + 2 文件，无子目录。计数调用次数。 */
function makeFetcher(calls: string[] = []): FigmaRequestFn {
  return (async (path: string) => {
    calls.push(path)
    if (/^https:\/\/api\.figma\.com\/v2\/teams\/\d+\/folders$/.test(path)) {
      return { folders: [{ id: '551', name: '设计稿' }] }
    }
    if (path === 'https://api.figma.com/v2/folders/551/files') {
      return {
        files: [
          {
            key: 'KEYaaaa1111aaaa1111aa1',
            name: '新 QueryX v6.1.0',
            last_modified: '2026-12-24T08:00:00Z',
          },
          { key: 'KEYbbbb2222bbbb2222bb2', name: '旧 QueryX v5', thumbnail_url: 'https://t/x.png' },
        ],
      }
    }
    if (path === 'https://api.figma.com/v2/folders/551/folders') return { folders: [] }
    throw new Error(`意外的请求路径：${path}`)
  }) as unknown as FigmaRequestFn
}

test('parseTeamId：裸数字 / team 页 URL / 非法输入', () => {
  assert.equal(parseTeamId('1602983314328335095'), '1602983314328335095')
  assert.equal(
    parseTeamId('https://www.figma.com/files/team/1602983314328335095/folder/551?fuid=1'),
    '1602983314328335095',
  )
  assert.throws(() => parseTeamId('https://www.figma.com/design/KEY/x'), /无法从输入提取 teamId/)
})

test('figmaListFiles：枚举目录 + 落盘快照 + 二次调用命中缓存', async () => {
  const restore = withProjectRoot()
  try {
    const calls: string[] = []
    const r1 = await figmaListFiles({ teamId: '123' }, makeFetcher(calls))
    assert.equal(r1.teamId, '123')
    assert.equal(r1.fromCache, false)
    assert.equal(r1.folderCount, 1)
    assert.equal(r1.fileCount, 2)
    assert.equal(r1.files[0]!.name, '新 QueryX v6.1.0')
    assert.equal(r1.files[0]!.folderPath, '设计稿')
    assert.equal(r1.files[1]!.thumbnailUrl, 'https://t/x.png')
    // 快照已落盘
    assert.ok(existsSync(join(figmaRootDir(), 'catalog-123.json')))

    // 二次调用零 API 请求
    const calls2: string[] = []
    const r2 = await figmaListFiles({ teamId: '123' }, makeFetcher(calls2))
    assert.equal(r2.fromCache, true)
    assert.equal(r2.fileCount, 2)
    assert.equal(calls2.length, 0)
  } finally {
    restore()
  }
})

test('figmaListFiles：keyword 过滤文件名', async () => {
  const restore = withProjectRoot()
  try {
    const r = await figmaListFiles({ teamId: '123', keyword: 'queryx v6' }, makeFetcher())
    assert.equal(r.fileCount, 1)
    assert.equal(r.files[0]!.fileKey, 'KEYaaaa1111aaaa1111aa1')
  } finally {
    restore()
  }
})

test('figmaListFiles：refresh 强制刷新绕过缓存', async () => {
  const restore = withProjectRoot()
  try {
    await figmaListFiles({ teamId: '123' }, makeFetcher())
    const calls: string[] = []
    const r = await figmaListFiles({ teamId: '123', refresh: true }, makeFetcher(calls))
    assert.equal(r.fromCache, false)
    assert.ok(calls.length > 0)
  } finally {
    restore()
  }
})

test('figmaListFiles：缺省 teamId 读登录态；无登录态报可操作错误', async () => {
  const restoreRoot = withProjectRoot()
  const restoreHome = withLoginTeamId('999')
  try {
    const r = await figmaListFiles({}, makeFetcher())
    assert.equal(r.teamId, '999')
  } finally {
    restoreHome()
    restoreRoot()
  }
  const restoreRoot2 = withProjectRoot()
  const restoreHome2 = withLoginTeamId('')
  try {
    await assert.rejects(figmaListFiles({}, makeFetcher()), /未配置 teamId/)
  } finally {
    restoreHome2()
    restoreRoot2()
  }
})
