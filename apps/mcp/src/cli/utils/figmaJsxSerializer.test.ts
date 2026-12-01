import { test } from 'node:test'
import assert from 'node:assert/strict'
import { serializeTree } from './figmaJsxSerializer'
import type { SimplifiedNode } from './figmaSimplify'

test('黑盒节点 → <Component props/>，props 内联', () => {
  const node: SimplifiedNode = {
    id: '1',
    name: 'Btn',
    type: 'INSTANCE',
    resolved: { component: 'Button', import: 'antd', props: { type: 'primary', children: '新增' } },
  }
  const out = serializeTree(node)
  assert.equal(out.tsx, '<Button type="primary">新增</Button>')
  assert.deepEqual(out.imports, ["import { Button } from 'antd'"])
})

test('有 flex 的 FRAME → <Flex ...>包裹子节点', () => {
  const node: SimplifiedNode = {
    id: '1',
    name: 'Row',
    type: 'FRAME',
    flex: { direction: 'vertical', gap: 16 },
    children: [
      { id: '2', name: 'T', type: 'TEXT', text: '标题' },
      {
        id: '3',
        name: 'Btn',
        type: 'INSTANCE',
        resolved: { component: 'Button', import: 'antd', props: { children: '确定' } },
      },
    ],
  }
  const out = serializeTree(node)
  assert.equal(out.tsx, '<Flex vertical gap={16}>\n  标题\n  <Button>确定</Button>\n</Flex>')
  assert.deepEqual(out.imports, ["import { Button, Flex } from 'antd'"])
})

test('同源 import 合并：两个 antd 组件 → 一条 import', () => {
  const node: SimplifiedNode = {
    id: '1',
    name: 'Root',
    type: 'FRAME',
    flex: { direction: 'horizontal' },
    children: [
      {
        id: '2',
        name: 'A',
        type: 'INSTANCE',
        resolved: { component: 'Button', import: 'antd', props: {} },
      },
      {
        id: '3',
        name: 'B',
        type: 'INSTANCE',
        resolved: { component: 'Tag', import: 'antd', props: {} },
      },
    ],
  }
  const out = serializeTree(node)
  assert.deepEqual(out.imports, ["import { Button, Tag } from 'antd'"])
})

test('未命中且不可转换的节点进 unresolved', () => {
  const node: SimplifiedNode = {
    id: '9',
    name: 'CustomChart',
    type: 'FRAME',
    children: [{ id: '10', name: 'vec', type: 'VECTOR' }],
  }
  const out = serializeTree(node)
  assert.ok(out.unresolved.some((u) => u.id === '9'))
})

test('RECTANGLE → <div> 带内联 style', () => {
  const node: SimplifiedNode = {
    id: '1',
    name: 'Divider',
    type: 'RECTANGLE',
    layout: { x: 0, y: 0, w: 200, h: 1 },
    style: { bg: '#e8e8e8' },
  }
  const out = serializeTree(node)
  assert.equal(out.tsx, "<div style={{ width: 200, height: 1, background: '#e8e8e8' }} />")
})

test('字符串属性值中的双引号被转义为 &quot;', () => {
  const node: SimplifiedNode = {
    id: '1',
    name: 'Tip',
    type: 'INSTANCE',
    resolved: { component: 'Tooltip', import: 'antd', props: { title: '说"你好"' } },
  }
  const out = serializeTree(node)
  assert.equal(out.tsx, '<Tooltip title="说&quot;你好&quot;" />')
})

test('boolean true → 裸属性名（不带=）；false → k={false}', () => {
  const node: SimplifiedNode = {
    id: '1',
    name: 'Ed',
    type: 'INSTANCE',
    resolved: {
      component: 'MonacoEditor',
      import: '@/components/MonacoEditor',
      props: { showNumber: true, readOnly: false, height: 240 },
    },
  }
  const out = serializeTree(node)
  assert.equal(out.tsx, '<MonacoEditor showNumber readOnly={false} height={240} />')
})

test('undefined / null 属性被跳过（不产生 name= 残尾）', () => {
  const node: SimplifiedNode = {
    id: '1',
    name: 'Ed',
    type: 'INSTANCE',
    resolved: {
      component: 'MonacoEditor',
      import: '@/components/MonacoEditor',
      props: { showNumber: true, readOnly: undefined, theme: null },
    },
  }
  const out = serializeTree(node)
  assert.equal(out.tsx, '<MonacoEditor showNumber />')
})

test('TEXT fontSize+fontWeight(bold) → <span style={{ fontSize, fontWeight }}>', () => {
  const node: SimplifiedNode = {
    id: '1',
    name: 'T',
    type: 'TEXT',
    text: '标题',
    fontSize: 16,
    fontWeight: 'bold',
  }
  const out = serializeTree(node)
  assert.equal(out.tsx, "<span style={{ fontSize: 16, fontWeight: 'bold' }}>标题</span>")
})

test('TEXT fontSize+fontWeight(normal) → 仅 fontSize（normal 省略）', () => {
  const node: SimplifiedNode = {
    id: '2',
    name: 'T',
    type: 'TEXT',
    text: '辅助',
    fontSize: 12,
    fontWeight: 'normal',
  }
  const out = serializeTree(node)
  assert.equal(out.tsx, '<span style={{ fontSize: 12 }}>辅助</span>')
})

test('TEXT 无 fontSize/fontWeight → 原始文本（不包 span）', () => {
  const node: SimplifiedNode = { id: '3', name: 'T', type: 'TEXT', text: '纯文本' }
  const out = serializeTree(node)
  assert.equal(out.tsx, '纯文本')
})

test('TEXT 配置 _text 后输出 <Text value="..." /> + 注册 import', () => {
  const node: SimplifiedNode = { id: '4', name: 'T', type: 'TEXT', text: '任务编号' }
  const out = serializeTree(node, { component: 'Text', import: '@/components/Text' })
  assert.equal(out.tsx, '<Text value="任务编号" />')
  assert.ok(out.imports.some((i) => i.includes('Text') && i.includes('@/components/Text')))
})

test('TEXT 配置 _text 后带 fontSize/fontWeight 输出 style', () => {
  const node: SimplifiedNode = {
    id: '5',
    name: 'T',
    type: 'TEXT',
    text: '标题',
    fontSize: 16,
    fontWeight: 'bold',
  }
  const out = serializeTree(node, { component: 'Text', import: '@/components/Text' })
  assert.equal(out.tsx, '<Text value="标题" style={{ fontSize: 16, fontWeight: \'bold\' }} />')
})

test('TEXT 配置 _text 后纯文本（无样式）也输出 Text 组件', () => {
  const node: SimplifiedNode = { id: '6', name: 'T', type: 'TEXT', text: '普通文本' }
  const out = serializeTree(node, { component: 'Text', import: '@/components/Text' })
  assert.equal(out.tsx, '<Text value="普通文本" />')
})

test('TEXT 配置 _text 后文本含双引号正确转义', () => {
  const node: SimplifiedNode = { id: '7', name: 'T', type: 'TEXT', text: '说"你好"' }
  const out = serializeTree(node, { component: 'Text', import: '@/components/Text' })
  assert.equal(out.tsx, '<Text value="说&quot;你好&quot;" />')
})

test('object 属性 → k={{...}}（JSX 字面量：key 无引号、字符串单引号、布尔原样）', () => {
  const node: SimplifiedNode = {
    id: '1',
    name: 'Ed',
    type: 'INSTANCE',
    resolved: {
      component: 'MonacoEditor',
      import: '@/components/MonacoEditor',
      props: { title: { showFormat: false, showCopy: true } },
    },
  }
  const out = serializeTree(node)
  assert.equal(out.tsx, '<MonacoEditor title={{ showFormat: false, showCopy: true }} />')
})

test("object 属性嵌套：title={{ config: { showFormat: false, label: 'SQL 语句' } }}", () => {
  const node: SimplifiedNode = {
    id: '1',
    name: 'Ed',
    type: 'INSTANCE',
    resolved: {
      component: 'MonacoEditor',
      import: '@/components/MonacoEditor',
      props: {
        title: { config: { showFormat: false, showCopy: false, label: 'SQL 语句' } },
      },
    },
  }
  const out = serializeTree(node)
  assert.equal(
    out.tsx,
    "<MonacoEditor title={{ config: { showFormat: false, showCopy: false, label: 'SQL 语句' } }} />",
  )
})

test('object 属性跳过 undefined/null 值，空对象 → {}', () => {
  const node: SimplifiedNode = {
    id: '1',
    name: 'Ed',
    type: 'INSTANCE',
    resolved: {
      component: 'MonacoEditor',
      import: '@/components/MonacoEditor',
      props: { title: { a: 1, b: undefined, c: null }, empty: {} },
    },
  }
  const out = serializeTree(node)
  assert.equal(out.tsx, '<MonacoEditor title={{ a: 1 }} empty={{}} />')
})

test('array 属性 → k={[...]}（元素为字符串/数字/布尔/对象）', () => {
  const node: SimplifiedNode = {
    id: '1',
    name: 'Tbl',
    type: 'INSTANCE',
    resolved: {
      component: 'Table',
      import: 'antd',
      props: { columns: [{ title: '名称', width: 100 }, { title: '年龄' }], flags: [1, true, 'x'] },
    },
  }
  const out = serializeTree(node)
  assert.equal(
    out.tsx,
    "<Table columns={[{ title: '名称', width: 100 }, { title: '年龄' }]} flags={[1, true, 'x']} />",
  )
})

test('generic 组件 → <Component<GenericName> ...>', () => {
  const node: SimplifiedNode = {
    id: '1',
    name: 'Table',
    type: 'INSTANCE',
    resolved: {
      component: 'Table',
      import: 'antd',
      props: { dataSource: 'dataSource' },
      generic: 'RecordType',
    },
  }
  const out = serializeTree(node)
  assert.equal(out.tsx, '<Table<RecordType> dataSource="dataSource" />')
})
