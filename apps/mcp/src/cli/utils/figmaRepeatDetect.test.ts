import { test } from 'node:test'
import assert from 'node:assert/strict'
import { detectRepeatGroups } from './figmaRepeatDetect'
import type { SimplifiedNode } from './figmaSimplify'

/** 构造 resolved 黑盒节点（无 children）。 */
function resolved(
  id: string,
  name: string,
  component: string,
  props: Record<string, unknown> = {},
): SimplifiedNode {
  return { id, name, type: 'FRAME', resolved: { component, import: 'antd', props } }
}

/** 构造 flex 容器节点。 */
function flex(
  id: string,
  name: string,
  direction: 'vertical' | 'horizontal',
  gap: number,
  children: SimplifiedNode[] = [],
): SimplifiedNode {
  return { id, name, type: 'FRAME', flex: { direction, gap }, children }
}

/** 构造 TEXT 节点。 */
function text(id: string, content: string): SimplifiedNode {
  return { id, name: content, type: 'TEXT', text: content }
}

test('真实 Drawer 场景：4 个连续 Row 各含 2 个 DetailRow → 检测到重复组', () => {
  const container = flex('c1', 'DetailRow', 'vertical', 16, [
    text('t0', '基本信息'),
    flex('r1', 'Row', 'horizontal', 32, [
      resolved('d1', '任务编号', 'DetailRow', { label: '任务编号', children: 'SQL123' }),
      resolved('d2', '所属项目', 'DetailRow', { label: '所属项目', children: 'proj' }),
    ]),
    flex('r2', 'Row', 'horizontal', 32, [
      resolved('d3', '任务发起时间', 'DetailRow', {
        label: '任务发起时间',
        children: '2026-06-24',
      }),
      resolved('d4', '耗时', 'DetailRow', { label: '耗时', children: '0.35s' }),
    ]),
    flex('r3', 'Row', 'horizontal', 32, [
      resolved('d5', '数据源名称', 'DetailRow', { label: '数据源名称', children: 'ds' }),
      resolved('d6', '库/Schema', 'DetailRow', { label: '库/Schema', children: 'db' }),
    ]),
    flex('r4', 'Row', 'horizontal', 32, [
      resolved('d7', '导入文件名', 'DetailRow', { label: '导入文件名', children: 'f.sql' }),
      resolved('d8', '文件类型', 'DetailRow', { label: '文件类型', children: 'sql' }),
    ]),
  ])

  const groups = detectRepeatGroups(container)

  // 外层 4 个 Row 重复 + 每个 Row 内 2 个 DetailRow 重复 = 1 + 4 = 5 组
  assert.equal(groups.length, 5)

  // 主要重复组：外层 4 个 Row（count 最大）
  const mainGroup = groups.find((g) => g.count === 4)
  assert.ok(mainGroup, '应有 count=4 的主重复组')
  assert.equal(mainGroup!.parentName, 'DetailRow')
  assert.equal(mainGroup!.startIndex, 1)
  assert.ok(
    mainGroup!.shape.includes('DetailRow'),
    `shape 应含 DetailRow，实际：${mainGroup!.shape}`,
  )

  // 内层重复组：每个 Row 内 2 个 DetailRow
  const innerGroups = groups.filter((g) => g.count === 2)
  assert.equal(innerGroups.length, 4)
})

test('结构签名忽略 props 值：不同 label/children 的 DetailRow 签名相同', () => {
  const root = flex('root', 'root', 'vertical', 0, [
    resolved('a', 'A', 'DetailRow', { label: 'X', children: '1' }),
    resolved('b', 'B', 'DetailRow', { label: 'Y', children: '2' }),
  ])
  const groups = detectRepeatGroups(root)
  assert.equal(groups.length, 1)
  assert.equal(groups[0]!.count, 2)
})

test('不连续的相同结构不合并为一组', () => {
  const root = flex('root', 'root', 'vertical', 0, [
    resolved('a', 'A', 'DetailRow'),
    resolved('b', 'B', 'DetailRow'),
    text('t1', '标题'),
    resolved('c', 'C', 'DetailRow'),
    resolved('d', 'D', 'DetailRow'),
  ])
  const groups = detectRepeatGroups(root)
  assert.equal(groups.length, 2)
  assert.equal(groups[0]!.count, 2)
  assert.equal(groups[1]!.count, 2)
  assert.equal(groups[1]!.startIndex, 3)
})

test('单个子节点不产生重复组', () => {
  const root = flex('root', 'root', 'vertical', 0, [resolved('a', 'A', 'DetailRow')])
  assert.equal(detectRepeatGroups(root).length, 0)
})

test('不同组件类型不算重复', () => {
  const root = flex('root', 'root', 'vertical', 0, [
    resolved('a', 'A', 'DetailRow'),
    resolved('b', 'B', 'Input'),
  ])
  assert.equal(detectRepeatGroups(root).length, 0)
})

test('flex 方向不同不算重复', () => {
  const root: SimplifiedNode = {
    id: 'root',
    name: 'root',
    type: 'FRAME',
    children: [
      { id: 'a', name: 'A', type: 'FRAME', flex: { direction: 'vertical', gap: 8 } },
      { id: 'b', name: 'B', type: 'FRAME', flex: { direction: 'horizontal', gap: 8 } },
    ],
  }
  assert.equal(detectRepeatGroups(root).length, 0)
})

test('嵌套重复：外层 Row 重复 + 内层 DetailRow 重复都检出', () => {
  const root = flex('root', 'root', 'vertical', 16, [
    flex('r1', 'Row', 'horizontal', 32, [
      resolved('a1', 'A', 'DetailRow', { label: 'X' }),
      resolved('b1', 'B', 'DetailRow', { label: 'Y' }),
    ]),
    flex('r2', 'Row', 'horizontal', 32, [
      resolved('a2', 'A', 'DetailRow', { label: 'Z' }),
      resolved('b2', 'B', 'DetailRow', { label: 'W' }),
    ]),
  ])
  const groups = detectRepeatGroups(root)
  // 外层：2 个 Row 重复
  // 内层：Row1 下 2 个 DetailRow 重复 + Row2 下 2 个 DetailRow 重复
  assert.equal(groups.length, 3)
  const outerGroup = groups.find((g) => g.parentId === 'root')
  assert.ok(outerGroup, '应有外层重复组')
  assert.equal(outerGroup!.count, 2)
})

test('shape 描述深度上限 2 层，不无限递归', () => {
  const deep: SimplifiedNode = {
    id: 'n1',
    name: 'deep',
    type: 'FRAME',
    flex: { direction: 'vertical', gap: 4 },
    children: [
      {
        id: 'n2',
        name: 'mid',
        type: 'FRAME',
        flex: { direction: 'horizontal', gap: 8 },
        children: [resolved('n3', 'leaf', 'Button'), resolved('n4', 'leaf2', 'Input')],
      },
    ],
  }
  const root = flex('root', 'root', 'vertical', 0, [deep, { ...deep, id: 'copy' }])
  const groups = detectRepeatGroups(root)
  assert.equal(groups.length, 1)
  // shape 含 FRAME(v) > [FRAME(h) > [Button, Input]]（深度 2 截断）
  assert.match(groups[0]!.shape, /FRAME\(v\) > \[/)
})

test('单子节点链不阻断深层重复检测（回归测试）', () => {
  // root → wrapper(1 kid) → drawer(1 kid) → container(3 kids: A, A, B)
  // wrapper 和 drawer 都只有 1 个子节点，但 container 里有 2 个连续 A
  const container = flex('c1', 'container', 'vertical', 16, [
    resolved('a', 'A', 'DetailRow', { label: 'X' }),
    resolved('b', 'B', 'DetailRow', { label: 'Y' }),
    text('t', 'title'),
  ])
  const drawer: SimplifiedNode = { id: 'd1', name: 'drawer', type: 'GROUP', children: [container] }
  const wrapper: SimplifiedNode = { id: 'w1', name: 'wrapper', type: 'FRAME', children: [drawer] }
  const root: SimplifiedNode = { id: 'root', name: 'root', type: 'CANVAS', children: [wrapper] }

  const groups = detectRepeatGroups(root)
  const containerGroup = groups.find((g) => g.parentName === 'container')
  assert.ok(containerGroup, '应穿透单子节点链检测到 container 内的重复')
  assert.equal(containerGroup!.count, 2)
})
