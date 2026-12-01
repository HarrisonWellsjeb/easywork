/**
 * Teambition 测试用例数据结构（从 /testcase/api/v3/ 内部 API 拉取）。
 *
 * 注意：测试用例 API 不在 Open API（open.teambition.com/api）中，
 * 需通过浏览器 session（www.teambition.com cookie）访问内部 API。
 */

/** 单条测试步骤。 */
export interface TbTestStep {
  /** 操作描述（如"点击登录按钮"） */
  desc: string
  /** 预期结果 */
  expected: string
}

/** Teambition 测试用例（精简版，仅保留自动化需要的字段）。 */
export interface TbTestcase {
  /** 用例 ID */
  id: string
  /** 用例标题 */
  title: string
  /** 优先级：P0 / P1 / P2 */
  priority: 'P0' | 'P1' | 'P2'
  /** 所属模块（commongroup 名称） */
  module: string
  /** 所属分组（ancestor group 名称） */
  group: string
  /** 分组树路径（如 ['591工作台主干', 'Oracle']） */
  groupPath: string[]
  /** 分组路径 ID（如 ['6a56...', '6a56...']） */
  groupIds: string[]
  /** 前置条件 */
  precondition: string
  /** 步骤列表 */
  steps: TbTestStep[]
  /** 完成状态 */
  status: 'done' | 'undone'
}

/** 测试计划信息。 */
export interface TbTestplan {
  /** 计划 ID */
  id: string
  /** 计划名称 */
  name: string
  /** 项目 ID */
  projectId: string
  /** 用例总数 */
  testcaseCount: number
  /** 未完成数 */
  undoneCount: number
  /** 用例列表 */
  testcases: TbTestcase[]
}
