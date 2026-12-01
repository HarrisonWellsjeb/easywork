import type { StatusNames } from '../config'

/**
 * 根据任务 scenariofieldconfig.icon 决定目标完成状态名。
 * @param icon 任务类型图标：'bug' 缺陷，'task' 任务
 * @param statusNames 状态名映射
 * @returns 目标状态名；未知类型返回 null
 */
export const resolveTargetStatus = (
  icon: string | null | undefined,
  statusNames: StatusNames = {},
): string | null => {
  if (icon === 'bug') return statusNames.defect || null
  if (icon === 'task') return statusNames.task || null
  return null
}
