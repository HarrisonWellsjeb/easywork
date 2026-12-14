import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  parseFigmaUrl,
  extractNodeIdFromHash,
  dumpFigmaArtifacts,
  buildTsxSource,
  toComponentName,
  loadFigmaNodeTree,
  shouldSplitFrames,
  figmaToCode,
} from './figmaToCode'
import type { SimplifiedNode } from '../utils/figmaSimplify'
import type { SerializeResult } from '../utils/figmaJsxSerializer'

type FigmaRequestFn = (typeof import('@easywork/figma'))['request']

const NODE_TREE = { nodes: { '10:20': { document: { id: '10:20', name: 'n', type: 'FRAME' } } } }

/** 构造带 .git 的临时项目根，并设 YQ_PROJECT_ROOT；返回 [root, 还原函数]。 */
function withProjectRoot(): [string, () => void] {
  const root = mkdtempSync(join(tmpdir(), 'figma-node-tree-'))
  mkdirSync(join(root, '.git'), { recursive: true })
  const prevRoot = process.env.YQ_PROJECT_ROOT
  const prevTaskDir = process.env.YUNQUDEV_TASK_DIR
  process.env.YQ_PROJECT_ROOT = root
  delete process.env.YUNQUDEV_TASK_DIR
  return [
    root,
    () => {
      if (prevRoot === undefined) delete process.env.YQ_PROJECT_ROOT
      else process.env.YQ_PROJECT_ROOT = prevRoot
      if (prevTaskDir === undefined) delete process.env.YUNQUDEV_TASK_DIR
      else process.env.YUNQUDEV_TASK_DIR = prevTaskDir
      rmSync(root, { recursive: true, force: true })
    },
  ]
}

test('parseFigmaUrl 解析 design URL query node-id（- → :）', () => {
  const r = parseFigmaUrl('https://www.figma.com/design/abc123File/Title?node-id=857-27371')
  assert.equal(r.fileKey, 'abc123File')
  assert.equal(r.nodeId, '857:27371')
})

test('parseFigmaUrl 解析 hash 形式 #node-id=1-2', () => {
  const r = parseFigmaUrl('https://www.figma.com/design/THEKEY/Page#node-id=1-2')
  assert.equal(r.fileKey, 'THEKEY')
  assert.equal(r.nodeId, '1:2')
})

test('extractNodeIdFromHash 裸 id 串 / 空 / 无效', () => {
  assert.equal(extractNodeIdFromHash('5-9'), '5-9')
  assert.equal(extractNodeIdFromHash('#node-id=3-4'), '3-4')
  assert.equal(extractNodeIdFromHash(''), null)
  assert.equal(extractNodeIdFromHash('foobar'), null)
})

test('parseFigmaUrl 缺 node-id 抛错', () => {
  assert.throws(() => parseFigmaUrl('https://www.figma.com/design/KEY/Page'), /缺少 node-id/)
})

test('parseFigmaUrl 非 design 路径抛错', () => {
  assert.throws(
    () => parseFigmaUrl('https://www.figma.com/file/KEY/Page?node-id=1-2'),
    /path 格式非法/,
  )
})

test('dumpFigmaArtifacts 落盘 figma-tree / figma-code.tsx / figma-meta 到 figma-out/，返回路径', () => {
  const taskDir = mkdtempSync(join(tmpdir(), 'figma-dump-'))
  const nodeId = '781:21071'
  const simplified: SimplifiedNode = {
    id: '781:21071',
    name: '测试节点',
    type: 'CANVAS',
  }
  const code: SerializeResult = {
    tsx: '<div>hi</div>',
    imports: ["import { Flex } from 'antd'"],
    unresolved: [],
  }
  const meta = { figmaName: '测试节点' }

  const { tsxArtifact, metaArtifact, treeArtifact } = dumpFigmaArtifacts(
    taskDir,
    nodeId,
    simplified,
    code,
    meta,
    'TestNode',
  )

  assert.equal(tsxArtifact, join(taskDir, 'figma-out', 'figma-code-781-21071.tsx'))
  assert.equal(metaArtifact, join(taskDir, 'figma-out', 'figma-meta-781-21071.json'))
  assert.equal(treeArtifact, join(taskDir, 'figma-out', 'figma-tree-781-21071.json'))
  assert.ok(existsSync(treeArtifact), `应存在 ${treeArtifact}`)
  assert.ok(existsSync(tsxArtifact), `应存在 ${tsxArtifact}`)
  assert.ok(existsSync(metaArtifact), `应存在 ${metaArtifact}`)
  assert.deepEqual(JSON.parse(readFileSync(treeArtifact, 'utf8')), simplified)
  const tsxContent = readFileSync(tsxArtifact, 'utf8')
  assert.match(tsxContent, /import \{ Flex \} from 'antd'/)
  assert.match(tsxContent, /export default function TestNode\(\)/)
  assert.match(tsxContent, /<div>hi<\/div>/)
  const metaJson = JSON.parse(readFileSync(metaArtifact, 'utf8')) as Record<string, unknown>
  assert.equal(metaJson.componentName, 'TestNode')
  assert.deepEqual(metaJson.unresolved, [])
  assert.deepEqual(metaJson.meta, meta)
})

test('dumpFigmaArtifacts 多设计稿按 nodeId 区分不覆盖', () => {
  const taskDir = mkdtempSync(join(tmpdir(), 'figma-dump-'))
  const a: SimplifiedNode = { id: '1:1', name: 'A', type: 'FRAME' }
  const b: SimplifiedNode = { id: '2:2', name: 'B', type: 'FRAME' }
  const code: SerializeResult = { tsx: '<div />', imports: [], unresolved: [] }

  dumpFigmaArtifacts(taskDir, '1:1', a, code, {}, 'CompA')
  dumpFigmaArtifacts(taskDir, '2:2', b, code, {}, 'CompB')

  const treeA = JSON.parse(
    readFileSync(join(taskDir, 'figma-out', 'figma-tree-1-1.json'), 'utf8'),
  ) as SimplifiedNode
  const treeB = JSON.parse(
    readFileSync(join(taskDir, 'figma-out', 'figma-tree-2-2.json'), 'utf8'),
  ) as SimplifiedNode
  assert.equal(treeA.name, 'A')
  assert.equal(treeB.name, 'B')
  // tsx 文件同样按 nodeId 区分
  assert.ok(existsSync(join(taskDir, 'figma-out', 'figma-code-1-1.tsx')))
  assert.ok(existsSync(join(taskDir, 'figma-out', 'figma-code-2-2.tsx')))
})

test('toComponentName 把节点名转 PascalCase，过滤非法字符，空名/数字开头回退', () => {
  assert.equal(toComponentName('Detail Panel', '1-1'), 'DetailPanel')
  assert.equal(toComponentName('task-detail', '1-1'), 'TaskDetail')
  assert.equal(toComponentName('2Factor', '1-1'), 'Figma2Factor')
  assert.equal(toComponentName('!!!', '9-9'), 'FigmaComponent_9-9')
})

test('buildTsxSource 组装 import 块 + 函数组件包裹 jsx', () => {
  const src = buildTsxSource(["import { Flex } from 'antd'"], '<Flex />', 'MyComp')
  assert.match(src, /^import \{ Flex \} from 'antd'\n\n/)
  assert.match(
    src,
    /export default function MyComp\(\) \{[\s\S]*return \([\s\S]*<Flex \/>[\s\S]*\)\n\}\n$/,
  )
})

test('buildTsxSource 无 import 时省略头部，空 tsx 兜底 TODO 注释', () => {
  const src = buildTsxSource([], '', 'Empty')
  assert.doesNotMatch(src, /^import/)
  assert.match(src, /TODO: 根节点无可见内容/)
})

test('loadFigmaNodeTree 旧任务目录缓存不再读取（废弃），走 API 兜底', async () => {
  const [root, restore] = withProjectRoot()
  try {
    const taskDir = join(root, '.yunqudev', 'workflow', 't1')
    mkdirSync(join(taskDir, '.meta', 'figma'), { recursive: true })
    writeFileSync(join(taskDir, '.meta', 'figma', '10-20.figma.json'), JSON.stringify(NODE_TREE))

    const fetcher = (async () => NODE_TREE) as unknown as FigmaRequestFn
    const r = await loadFigmaNodeTree(
      'https://www.figma.com/design/fileA/P?node-id=10-20',
      'fileA',
      '10:20',
      fetcher,
    )
    assert.equal((r.document as { name?: string })?.name, 'n')
    // 新缓存回写生效
    assert.ok(existsSync(join(root, '.yunqudev', 'figma', 'fileA', '10-20.figma.json')))
  } finally {
    restore()
  }
})

test('loadFigmaNodeTree 缓存 .yunqudev/figma/<fileKey>/ 命中，不请求 API', async () => {
  const [root, restore] = withProjectRoot()
  try {
    const cacheFile = join(root, '.yunqudev', 'figma', 'fileA', '10-20.figma.json')
    mkdirSync(join(cacheFile, '..'), { recursive: true })
    writeFileSync(cacheFile, JSON.stringify(NODE_TREE))

    const failFetcher = (() => {
      throw new Error('不应请求 API')
    }) as unknown as FigmaRequestFn
    const r = await loadFigmaNodeTree(
      'https://www.figma.com/design/fileA/P?node-id=10-20',
      'fileA',
      '10:20',
      failFetcher,
    )
    assert.equal((r.document as { name?: string })?.name, 'n')
  } finally {
    restore()
  }
})

test('loadFigmaNodeTree 兜底 API：请求后回写新缓存 .yunqudev/figma/<fileKey>/', async () => {
  const [root, restore] = withProjectRoot()
  try {
    const seen: { path?: string; timeout?: number } = {}
    const fetcher = (async (path: string, opts?: { timeout?: number }) => {
      seen.path = path
      seen.timeout = opts?.timeout
      return NODE_TREE
    }) as unknown as FigmaRequestFn

    const r = await loadFigmaNodeTree(
      'https://www.figma.com/design/fileA/P?node-id=10-20',
      'fileA',
      '10:20',
      fetcher,
    )
    assert.equal(seen.path, '/files/fileA/nodes')
    assert.equal(seen.timeout, 180000)
    const cacheFile = join(root, '.yunqudev', 'figma', 'fileA', '10-20.figma.json')
    assert.ok(existsSync(cacheFile), `应回写缓存 ${cacheFile}`)
    assert.deepEqual(JSON.parse(readFileSync(cacheFile, 'utf8')), NODE_TREE)
    assert.equal((r.document as { name?: string })?.name, 'n')
  } finally {
    restore()
  }
})

test('loadFigmaNodeTree 无缓存时兜底 API 并返回 document', async () => {
  const [, restore] = withProjectRoot()
  try {
    const fetcher = (async () => NODE_TREE) as unknown as FigmaRequestFn
    const r = await loadFigmaNodeTree(
      'https://www.figma.com/design/fileA/P?node-id=10-20',
      'fileA',
      '10:20',
      fetcher,
    )
    assert.equal((r.document as { name?: string })?.name, 'n')
  } finally {
    restore()
  }
})

test('shouldSplitFrames：CANVAS/SECTION 或 ≥2 个 FRAME 时拆分，单 FRAME 不拆', () => {
  assert.equal(shouldSplitFrames({ type: 'CANVAS' }), true)
  assert.equal(shouldSplitFrames({ type: 'SECTION' }), true)
  assert.equal(
    shouldSplitFrames({
      type: 'FRAME',
      children: [{ type: 'FRAME' }, { type: 'FRAME' }],
    }),
    true,
  )
  assert.equal(
    shouldSplitFrames({
      type: 'FRAME',
      children: [{ type: 'FRAME' }],
    }),
    false,
  )
})

test('figmaToCode 画板拆分：CANVAS 拆成逐画板 tsx + meta，RECTANGLE 跳过并列入 skipped', async () => {
  const [root, restore] = withProjectRoot()
  try {
    const canvas = {
      id: '10:20',
      name: 'Page 1',
      type: 'CANVAS',
      children: [
        {
          id: 'f1',
          name: 'List View',
          type: 'FRAME',
          absoluteBoundingBox: { x: 0, y: 0, width: 1440, height: 842 },
          children: [
            {
              id: 'f1t',
              name: 'Title',
              type: 'TEXT',
              characters: '数据治理概览',
              absoluteBoundingBox: { x: 10, y: 10, width: 100, height: 20 },
            },
          ],
        },
        {
          id: 'f2',
          name: 'Empty State',
          type: 'FRAME',
          absoluteBoundingBox: { x: 1500, y: 0, width: 1440, height: 842 },
        },
        {
          id: 'shot1',
          name: '旧版截图',
          type: 'RECTANGLE',
          absoluteBoundingBox: { x: 3000, y: 0, width: 800, height: 600 },
        },
      ],
    }
    const cacheFile = join(root, '.yunqudev', 'figma', 'fileA', '10-20.figma.json')
    mkdirSync(join(cacheFile, '..'), { recursive: true })
    writeFileSync(cacheFile, JSON.stringify({ nodes: { '10:20': { document: canvas } } }))

    const failFetcher = (() => {
      throw new Error('不应请求 API')
    }) as unknown as FigmaRequestFn
    await loadFigmaNodeTree(
      'https://www.figma.com/design/fileA/P?node-id=10-20',
      'fileA',
      '10:20',
      failFetcher,
    )
    const r = (await figmaToCode('https://www.figma.com/design/fileA/P?node-id=10-20')) as {
      frames: { id: string; name: string }[]
      outputs: { frameId: string; tsx: string; metaFile: string }[]
      skipped?: { id: string; type: string }[]
    }
    assert.deepEqual(
      r.frames.map((f) => f.id),
      ['f1', 'f2'],
    )
    assert.equal(r.outputs.length, 2)
    assert.equal(r.skipped?.[0]?.type, 'RECTANGLE')
    // 逐画板产物落盘
    const outDir = join(root, '.yunqudev', 'figma', 'fileA', 'code')
    assert.ok(existsSync(join(outDir, 'figma-code-f1.tsx')))
    assert.ok(existsSync(join(outDir, 'figma-meta-f1.json')))
    assert.ok(existsSync(join(outDir, 'figma-code-f2.tsx')))
    const tsx = readFileSync(join(outDir, 'figma-code-f1.tsx'), 'utf8')
    assert.match(tsx, /export default function ListView\(\)/)
  } finally {
    restore()
  }
})
