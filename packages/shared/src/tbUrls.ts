/**
 * Teambition web 链接模板与构造——e2e 管理台 / 报告的 TB 跳转统一出口。
 * 用例在测试计划页内展示，TB 无用例级稳定 web 深链，用例跳转落点即计划页；
 * 计划链接由稳定的 testplanId 构造，agent 回填的 testplan.url 优先。
 */

/** TB 测试计划 web 链接模板（测试管理页，seed 与真实上报同型）。 */
export const TB_PLAN_URL_TEMPLATE = 'https://tocs.teambition.net/testplan/{testplanId}'

/**
 * 由 testplanId 构造测试计划 web 链接。
 * @returns 空 id 返回空串（调用方退纯文本，不渲染死链）
 */
export const buildTbPlanUrl = (testplanId: string | undefined | null): string => {
  const id = String(testplanId ?? '').trim()
  return id ? TB_PLAN_URL_TEMPLATE.replace('{testplanId}', encodeURIComponent(id)) : ''
}
