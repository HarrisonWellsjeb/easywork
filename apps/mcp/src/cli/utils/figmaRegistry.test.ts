import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  loadRegistry,
  loadLayoutConfig,
  lookupComponent,
  normalizeName,
  normalizePropKey,
  resolveComponent,
} from './figmaRegistry'

test('loadRegistry 从项目根目录读取 figma2codeMap.json', () => {
  const dir = mkdtempSync(join(tmpdir(), 'figma-reg-'))
  try {
    writeFileSync(
      join(dir, 'figma2codeMap.json'),
      JSON.stringify({
        button: { component: 'Button', import: 'antd', props: { type: { from: 'type' } } },
      }),
    )
    process.env.YQ_PROJECT_ROOT = dir
    const reg = loadRegistry()
    assert.equal(reg['button']?.component, 'Button')
  } finally {
    rmSync(dir, { recursive: true, force: true })
    delete process.env.YQ_PROJECT_ROOT
  }
})

test('loadRegistry 文件缺失时返回空对象（不抛错）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'figma-reg-empty-'))
  try {
    process.env.YQ_PROJECT_ROOT = dir
    assert.deepEqual(loadRegistry(), {})
  } finally {
    rmSync(dir, { recursive: true, force: true })
    delete process.env.YQ_PROJECT_ROOT
  }
})

test('lookupComponent 按 name 命中，未命中返回 undefined', () => {
  const dir = mkdtempSync(join(tmpdir(), 'figma-reg-lookup-'))
  try {
    writeFileSync(
      join(dir, 'figma2codeMap.json'),
      JSON.stringify({ tag: { component: 'Tag', import: 'antd' } }),
    )
    process.env.YQ_PROJECT_ROOT = dir
    loadRegistry()
    assert.equal(lookupComponent('Tag')?.component, 'Tag')
    assert.equal(lookupComponent('Nope'), undefined)
  } finally {
    rmSync(dir, { recursive: true, force: true })
    delete process.env.YQ_PROJECT_ROOT
  }
})

test('normalizeName 去空格+小写', () => {
  assert.equal(normalizeName('Input Search'), 'inputsearch')
  assert.equal(normalizeName('Button'), 'button')
})

test('normalizePropKey 去#hash后缀+去空格+小写', () => {
  assert.equal(normalizePropKey('Type'), 'type')
  assert.equal(normalizePropKey('Button Text#293:20'), 'buttontext')
  assert.equal(normalizePropKey('Dander'), 'dander')
})

test('lookupComponent 支持 nameAliases 同义匹配', () => {
  const dir = mkdtempSync(join(tmpdir(), 'figma-reg-alias-'))
  try {
    writeFileSync(
      join(dir, 'figma2codeMap.json'),
      JSON.stringify({
        tag: { component: 'Tag', import: 'antd-yq', nameAliases: ['TagColorful', 'Tag/Colorful'] },
      }),
    )
    process.env.YQ_PROJECT_ROOT = dir
    loadRegistry()
    assert.equal(lookupComponent('Tag')?.component, 'Tag')
    assert.equal(lookupComponent('tagcolorful')?.component, 'Tag')
    assert.equal(lookupComponent('Tag/Colorful')?.component, 'Tag')
  } finally {
    rmSync(dir, { recursive: true, force: true })
    delete process.env.YQ_PROJECT_ROOT
  }
})

test('规则①枚举映射：Type=Primary → type=primary（属性 key 归一化匹配）', () => {
  const reg = {
    button: {
      component: 'Button',
      import: 'antd',
      props: {
        type: { from: 'type', map: { Primary: 'primary', Default: 'default' }, default: 'default' },
      },
    },
  }
  // 真实数据：属性 key 可能带 #hash 后缀或大小写不一致，from:'type' 经归一化后能命中 'Type'/'Type#515:0'
  const node = {
    name: 'Button',
    componentProperties: { Type: { value: 'Primary', type: 'VARIANT' } },
  }
  assert.deepEqual(resolveComponent(node, reg), {
    component: 'Button',
    import: 'antd',
    props: { type: 'primary' },
  })
})

test('规则①枚举映射：值不在 map 内 → 用 default', () => {
  const reg = {
    button: {
      component: 'Button',
      import: 'antd',
      props: { type: { from: 'type', map: { Primary: 'primary' }, default: 'default' } },
    },
  }
  const node = {
    name: 'Button',
    componentProperties: { Type: { value: 'Ghost', type: 'VARIANT' } },
  }
  assert.deepEqual(resolveComponent(node, reg)?.props, { type: 'default' })
})

test('规则②取文本：children = 实例内部第一个 TEXT 子节点', () => {
  const reg = {
    button: { component: 'Button', import: 'antd', props: { children: { text: true as const } } },
  }
  // 真实数据：文本有时硬编码在内部子节点，不读 componentProperties
  // 注：RegistryNode 用 text 字段（figmaSimplify 已将 Figma 的 characters 规整为 text）
  const node = { name: 'Button', componentProperties: {}, children: [{ text: '新增商品' }] }
  assert.deepEqual(resolveComponent(node, reg)?.props, { children: '新增商品' })
})

test('规则③占位符：dataSource = 固定变量名', () => {
  const reg = {
    table: {
      component: 'Table',
      import: 'antd',
      props: { dataSource: { from: 'placeholder', value: 'dataSource' } },
    },
  }
  const node = { name: 'Table', componentProperties: {} }
  assert.deepEqual(resolveComponent(node, reg)?.props, { dataSource: 'dataSource' })
})

test('keyAliases 容错：Dander → danger（真实数据拼写错误场景）', () => {
  const reg = {
    button: {
      component: 'Button',
      import: 'antd',
      keyAliases: { dander: 'danger' },
      props: { danger: { from: 'danger', type: 'boolean' } },
    },
  }
  const node = {
    name: 'Button',
    componentProperties: { Dander: { value: 'True', type: 'VARIANT' } },
  }
  assert.deepEqual(resolveComponent(node, reg)?.props, { danger: true })
})

test('规则④布尔：Border=Yes → bordered=true', () => {
  const reg = {
    tag: {
      component: 'Tag',
      import: 'antd-yq',
      props: {
        bordered: { from: 'border', type: 'boolean', trueValues: ['Yes'], falseValues: ['No'] },
      },
    },
  }
  const n1 = { name: 'Tag', componentProperties: { Border: { value: 'Yes', type: 'VARIANT' } } }
  assert.deepEqual(resolveComponent(n1, reg)?.props, { bordered: true })
  const n2 = { name: 'Tag', componentProperties: { Border: { value: 'No', type: 'VARIANT' } } }
  assert.deepEqual(resolveComponent(n2, reg)?.props, { bordered: false })
})

test('规则⑤大小写：color=Green → yqColor=green', () => {
  const reg = {
    tag: {
      component: 'Tag',
      import: 'antd-yq',
      props: { yqColor: { from: 'color', case: 'lower' } },
    },
  }
  const node = { name: 'Tag', componentProperties: { color: { value: 'Green', type: 'VARIANT' } } }
  assert.deepEqual(resolveComponent(node, reg)?.props, { yqColor: 'green' })
})

test('规则⑥条件派生：disabled=true 派生 readOnly+theme', () => {
  const reg = {
    monacoeditor: {
      component: 'MonacoEditor',
      import: '@/components/MonacoEditor',
      props: {
        readOnly: { when: { disabled: true }, value: true },
        theme: { when: { disabled: true }, value: 'gray' },
      },
    },
  }
  const n1 = {
    name: 'MonacoEditor',
    componentProperties: { disabled: { value: 'true', type: 'BOOLEAN' } },
  }
  assert.deepEqual(resolveComponent(n1, reg)?.props, { readOnly: true, theme: 'gray' })
  const n2 = {
    name: 'MonacoEditor',
    componentProperties: { disabled: { value: 'false', type: 'BOOLEAN' } },
  }
  assert.deepEqual(resolveComponent(n2, reg)?.props, {})
})

test('规则⑦条件嵌套对象：任一 show 为 true → title 组装', () => {
  const reg = {
    monacoeditor: {
      component: 'MonacoEditor',
      import: '@/components/MonacoEditor',
      props: {
        title: {
          when: { anyOfTrue: ['showFormat', 'showCopy'] },
          object: {
            showFormat: { from: 'showFormat', type: 'boolean' },
            label: { from: 'label' },
          },
        },
      },
    },
  }
  const n1 = {
    name: 'MonacoEditor',
    componentProperties: {
      showFormat: { value: 'true', type: 'BOOLEAN' },
      label: { value: 'SQL', type: 'TEXT' },
    },
  }
  assert.deepEqual(resolveComponent(n1, reg)?.props, { title: { showFormat: true, label: 'SQL' } })
  const n2 = {
    name: 'MonacoEditor',
    componentProperties: {
      showFormat: { value: 'false', type: 'BOOLEAN' },
      showCopy: { value: 'false', type: 'BOOLEAN' },
    },
  }
  assert.deepEqual(resolveComponent(n2, reg)?.props, {})
})

test('规则①unless 修饰符：值等于 unless 时省略（省略组件默认值，如 label 默认 SQL 语句）', () => {
  const reg = {
    monacoeditor: {
      component: 'MonacoEditor',
      import: '@/components/MonacoEditor',
      props: {
        title: {
          when: { anyOfTrue: ['showLabel'] },
          object: {
            config: {
              when: {},
              object: {
                showFormat: { from: 'showFormat', type: 'boolean' },
                label: { from: 'label', unless: 'SQL 语句' },
              },
            },
          },
        },
      },
    },
  }
  // label 为默认值 "SQL 语句" → unless 命中，省略 label；title 仍含 config 其余字段
  const n1 = {
    name: 'MonacoEditor',
    componentProperties: {
      showLabel: { value: 'true', type: 'BOOLEAN' },
      label: { value: 'SQL 语句', type: 'TEXT' },
      showFormat: { value: 'false', type: 'BOOLEAN' },
    },
  }
  assert.deepEqual(resolveComponent(n1, reg)?.props, {
    title: { config: { showFormat: false } },
  })
  // label 为非默认值 → 保留 label
  const n2 = {
    name: 'MonacoEditor',
    componentProperties: {
      showLabel: { value: 'true', type: 'BOOLEAN' },
      label: { value: '任务详情', type: 'TEXT' },
      showFormat: { value: 'false', type: 'BOOLEAN' },
    },
  }
  assert.deepEqual(resolveComponent(n2, reg)?.props, {
    title: { config: { showFormat: false, label: '任务详情' } },
  })
})

test('规则⑧布局边界：height 从 node.layout.h 取', () => {
  const reg = {
    monacoeditor: {
      component: 'MonacoEditor',
      import: '@/components/MonacoEditor',
      props: { height: { from: 'bounds', field: 'height' } },
    },
  }
  const node = { name: 'MonacoEditor', componentProperties: {}, layout: { h: 240 } }
  assert.deepEqual(resolveComponent(node, reg)?.props, { height: 240 })
})

test('Bug2 真实数据：BOOLEAN 原生 false 不被转成字符串"false"（默认值规则保留原生布尔）', () => {
  // 真实数据：showFormat#478:0 = false（BOOLEAN 原生布尔）。规则⑦子规则无 type:boolean、仅 default，
  // 走通用 from 分支应原样返回布尔 false（旧逻辑 String(false)="false" 是 bug）。
  const reg = {
    monacoeditor: {
      component: 'MonacoEditor',
      import: '@/components/MonacoEditor',
      props: {
        title: {
          when: { anyOfTrue: ['showFormat', 'showCopy'] },
          object: {
            showFormat: { from: 'showFormat', default: true },
            showCopy: { from: 'showCopy', default: true },
          },
        },
      },
    },
  }
  // showFormat 显式 false（原生布尔），anyOfTrue 仅靠 showCopy=true 成立
  const node = {
    name: 'MonacoEditor',
    componentProperties: {
      'showFormat#478:0': { value: false, type: 'BOOLEAN' },
      'showCopy#478:1': { value: true, type: 'BOOLEAN' },
    },
  }
  const r = resolveComponent(node, reg)
  assert.deepEqual(r?.props, { title: { showFormat: false, showCopy: true } })
})

test('Bug2 keyAliases 下 BOOLEAN 原生布尔 + VARIANT 字符串真值混合判定一致', () => {
  // disabled 是 BOOLEAN 真 boolean true；when:{disabled:true} 必须命中（旧逻辑 String 比较 "true" 也成立，但原生布尔需 toBool 统一）
  const reg = {
    a: { component: 'A', import: 'antd', props: { on: { when: { disabled: true }, value: true } } },
  }
  const n = { name: 'A', componentProperties: { disabled: { value: true, type: 'BOOLEAN' } } }
  assert.deepEqual(resolveComponent(n, reg)?.props, { on: true })
})

test('Bug3 Input placeholder 读 componentProperties 的 Text 属性（非内部首个文本节点）', () => {
  // 真实数据：placeholder 在 componentProperties Text#515:158，不在内部 TEXT 子节点
  const reg = {
    'input/basic': { component: 'Input', import: 'antd', props: { placeholder: { from: 'Text' } } },
  }
  const node = {
    name: 'Input/Basic',
    componentProperties: { 'Text#515:158': { value: '请输入数据源名称', type: 'TEXT' } },
    children: [{ text: 'Prefix' }],
  }
  assert.deepEqual(resolveComponent(node, reg)?.props, { placeholder: '请输入数据源名称' })
})

test('alternatives 条件切换组件：resizable=true → ResizableTable', () => {
  const reg = {
    table: {
      component: 'Table',
      import: 'antd',
      alternatives: [
        {
          when: { resizable: true },
          component: 'ResizableTable',
          import: '@/components/ResizableTableNew',
        },
      ],
    },
  }
  const n = {
    name: 'Table',
    componentProperties: { resizable: { value: 'true', type: 'BOOLEAN' } },
  }
  const r = resolveComponent(n, reg)
  assert.equal(r?.component, 'ResizableTable')
  assert.equal(r?.import, '@/components/ResizableTableNew')
})

test('规则⑨ DetailRow: childText 取 label + childValue 取 value', () => {
  const reg = {
    detailrow: {
      component: 'DetailRow',
      import: '@/components/DetailRow',
      props: {
        label: { from: 'childText', childName: 'Input Label' },
        children: { from: 'childValue' },
      },
    },
  }
  // 真实数据：DetailRow FRAME 内含一个 INSTANCE（label 文本在名为 "Input Label" 的 TEXT 子节点）
  // + 一个直接 TEXT 子节点（value）
  const node = {
    name: 'DetailRow',
    children: [
      {
        name: 'Input Label Horizontal',
        type: 'INSTANCE',
        children: [{ name: 'Input Label', type: 'TEXT', characters: '任务编号' }],
      },
      { type: 'TEXT', characters: 'SQLIMP1782198411' },
    ],
  }
  assert.deepEqual(resolveComponent(node, reg), {
    component: 'DetailRow',
    import: '@/components/DetailRow',
    props: { label: '任务编号', children: 'SQLIMP1782198411' },
  })
})

test('规则⑨ childValue 无直接 TEXT 子节点时返回 undefined（不进 props）', () => {
  const reg = { a: { component: 'A', import: 'antd', props: { v: { from: 'childValue' } } } }
  const node = { name: 'A', children: [{ type: 'INSTANCE' }] }
  assert.deepEqual(resolveComponent(node, reg)?.props, {})
})

test('未命中 name 返回 null', () => {
  assert.equal(resolveComponent({ name: 'Nope' }, {}), null)
  assert.equal(resolveComponent({}, {}), null)
})

test('loadLayoutConfig 读取 registry 的 _layout 键（缺失返回空对象）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'figma-reg-layout-'))
  try {
    writeFileSync(
      join(dir, 'figma2codeMap.json'),
      JSON.stringify({
        _layout: { excludeNames: ['Menu', 'Sidebar'], excludeTypes: ['RECTANGLE'] },
        button: { component: 'Button', import: 'antd' },
      }),
    )
    process.env.YQ_PROJECT_ROOT = dir
    loadRegistry()
    assert.deepEqual(loadLayoutConfig(), {
      excludeNames: ['Menu', 'Sidebar'],
      excludeTypes: ['RECTANGLE'],
    })
  } finally {
    rmSync(dir, { recursive: true, force: true })
    delete process.env.YQ_PROJECT_ROOT
  }
})

test('loadLayoutConfig 无 _layout 键时返回空对象', () => {
  const dir = mkdtempSync(join(tmpdir(), 'figma-reg-nolayout-'))
  try {
    writeFileSync(
      join(dir, 'figma2codeMap.json'),
      JSON.stringify({ button: { component: 'Button', import: 'antd' } }),
    )
    process.env.YQ_PROJECT_ROOT = dir
    loadRegistry()
    assert.deepEqual(loadLayoutConfig(), {})
  } finally {
    rmSync(dir, { recursive: true, force: true })
    delete process.env.YQ_PROJECT_ROOT
  }
})

test('规则⑦ 空 when {} 始终通过，实现无条件嵌套包装 { config: { ... } }', () => {
  const reg = {
    monacoeditor: {
      component: 'MonacoEditor',
      import: '@/components/MonacoEditor',
      props: {
        height: { from: 'bounds', field: 'height' },
        title: {
          when: { anyOfTrue: ['showFormat', 'showLabel'] },
          object: {
            config: {
              when: {},
              object: {
                showFormat: { from: 'showformat' },
                showExpand: { from: 'showexpand' },
              },
            },
          },
        },
      },
    },
  }
  const node = {
    name: 'MonacoEditor',
    type: 'INSTANCE',
    componentProperties: {
      showFormat: { value: false, type: 'BOOLEAN' },
      showExpand: { value: false, type: 'BOOLEAN' },
      showLabel: { value: true, type: 'BOOLEAN' },
    },
    layout: { h: 428 },
  }
  const result = resolveComponent(node, reg)
  assert.deepEqual(result?.props, {
    height: 428,
    title: { config: { showFormat: false, showExpand: false } },
  })
})

test('规则⑦ 空 when 内层子规则为 undefined 时不输出该 key', () => {
  const reg = {
    editor: {
      component: 'Editor',
      import: 'antd',
      props: {
        title: {
          when: {},
          object: {
            config: {
              when: {},
              object: {
                showA: { from: 'showa' },
                showB: { from: 'showb' },
              },
            },
          },
        },
      },
    },
  }
  const node = {
    name: 'Editor',
    componentProperties: { showA: { value: true, type: 'BOOLEAN' } },
  }
  const result = resolveComponent(node, reg)
  assert.deepEqual(result?.props, { title: { config: { showA: true } } })
})
