// 匹配 <4 位大写字母>-<数字>，如 LTNQ-1234、ABCD-42
const TB_ID_RE = /[A-Z]{4}-\d+/g

/**
 * 从 MR 标题提取 Teambition 短编号，去重并保留首次出现顺序。
 */
export const parseTeambitionIds = (title: string | undefined | null): string[] => {
  if (!title) return []
  const matches = title.match(TB_ID_RE)
  if (!matches) return []
  return [...new Set(matches)]
}
