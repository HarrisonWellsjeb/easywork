import type { SimplifiedNode } from './figmaSimplify'

/** 检测到的重复组（供 LLM 判断是否折叠为 .map() 渲染）。 */
export interface RepeatGroup {
  /** 重复组所在父节点 id。 */
  parentId: string
  /** 重复组所在父节点 name（LLM 定位用）。 */
  parentName: string
  /** 连续重复子节点起始下标（父节点 children 数组中的位置）。 */
  startIndex: number
  /** 连续重复次数（≥2）。 */
  count: number
  /** 重复单元的可读形状描述。 */
  shape: string
}

/**
 * 计算节点的结构签名——只看"骨架"不看"数据"。
 * 同一布局槽位（如 DetailRow 行）结构签名相同、仅 props/text 值不同。
 * 不含：id、name、text、resolved.props、fontSize、style。
 */
function structSignature(node: SimplifiedNode): string {
  const parts: string[] = [node.type]
  if (node.flex) {
    const f = node.flex
    parts.push(`F(${f.direction},${f.gap ?? ''})`)
  }
  if (node.resolved) {
    parts.push(`R:${node.resolved.component}`)
  }
  if (node.type === 'TEXT') parts.push('T')
  if (node.children?.length) {
    parts.push(`[${node.children.map(structSignature).join(',')}]`)
  }
  return parts.join('|')
}

/** 方向缩写。 */
const DIR_SHORT: Record<string, string> = { vertical: 'v', horizontal: 'h' }

/**
 * 生成结构签名的可读描述（供 LLM 快速理解重复单元形状），深度上限 2 层。
 */
function describeShape(node: SimplifiedNode, depth = 0): string {
  if (node.resolved) return node.resolved.component
  if (node.type === 'TEXT') return 'TEXT'
  const dir = node.flex ? (DIR_SHORT[node.flex.direction] ?? node.flex.direction) : ''
  const tag = node.flex ? `${node.type}(${dir})` : node.type
  if (depth >= 2 || !node.children?.length) return tag
  const kids = node.children.map((c) => describeShape(c, depth + 1)).join(', ')
  return `${tag} > [${kids}]`
}

/**
 * 检测树中所有重复组：同一父节点下连续 N≥2 个子节点结构签名相同。
 * @param root SimplifiedNode 根节点
 * @returns 重复组列表（按树遍历顺序）
 */
export function detectRepeatGroups(root: SimplifiedNode): RepeatGroup[] {
  const groups: RepeatGroup[] = []

  function scan(node: SimplifiedNode): void {
    const children = node.children
    if (!children) return

    // 检测连续重复（仅 2+ 子节点才有意义）
    if (children.length >= 2) {
      let i = 0
      while (i < children.length) {
        const sig = structSignature(children[i]!)
        let j = i + 1
        while (j < children.length && structSignature(children[j]!) === sig) j++
        if (j - i >= 2) {
          groups.push({
            parentId: node.id,
            parentName: node.name,
            startIndex: i,
            count: j - i,
            shape: describeShape(children[i]!),
          })
        }
        i = j
      }
    }

    // 始终递归——不能因子节点少就跳过（路径上单子节点链会阻断深层检测）
    for (const child of children) scan(child)
  }

  scan(root)
  return groups
}
