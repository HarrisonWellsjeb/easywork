/**
 * Teambition web 链接模板与构造——e2e 管理台 / 报告的 TB 跳转统一出口。
 * 用例在测试计划页内展示，TB 无用例级稳定 web 深链，用例跳转落点即计划页
 * （真实 URL 形如 www.teambition.com/project/{ObjectId}/testplan/{ObjectId}/group/{groupId}，
 * group 段为分组视图参数，库内无 groupId 时落计划页即可）。
 * 两个 ID 均须为 TB ObjectId（24 位十六进制）；项目短编号（如 OYUZ）拼不出可跳链接，返回空串。
 */

/** TB 测试计划 web 链接模板（projectId/testplanId 均为 24 位十六进制 ObjectId）。 */
export const TB_PLAN_URL_TEMPLATE =
  'https://www.teambition.com/project/{projectId}/testplan/{testplanId}'

/** TB 执行用例深链模板：打开计划内该用例 Modal（group/all = 全部分组视图）。 */
export const TB_CASE_URL_TEMPLATE = `${TB_PLAN_URL_TEMPLATE}/group/all/testcase/{caseId}`

const OBJECT_ID_RE = /^[0-9a-f]{24}$/i

/**
 * 由 projectId + testplanId 构造测试计划 web 链接（agent 回填的 testplan.url 存在时调用方应优先用之）。
 * @returns 任一 ID 缺失或非 ObjectId 形状返回空串（调用方退纯文本，不渲染死链）
 */
export const buildTbPlanUrl = (
  projectId: string | undefined | null,
  testplanId: string | undefined | null,
): string => {
  const pid = String(projectId ?? '').trim()
  const tid = String(testplanId ?? '').trim()
  if (!OBJECT_ID_RE.test(pid) || !OBJECT_ID_RE.test(tid)) return ''
  return TB_PLAN_URL_TEMPLATE.replace('{projectId}', pid).replace('{testplanId}', tid)
}

/**
 * 构造执行用例深链（打开 TB 内该用例 Modal）。
 * @returns 任一 ID 缺失或非 ObjectId 形状（如 ad-hoc 自造 slug）返回空串（调用方退计划页或纯文本）
 */
export const buildTbCaseUrl = (
  projectId: string | undefined | null,
  testplanId: string | undefined | null,
  caseId: string | undefined | null,
): string => {
  const cid = String(caseId ?? '').trim()
  const plan = buildTbPlanUrl(projectId, testplanId)
  return plan && OBJECT_ID_RE.test(cid) ? `${plan}/group/all/testcase/${cid}` : ''
}
