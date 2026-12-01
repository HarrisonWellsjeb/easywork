/**
 * 校验 GitLab webhook 的 X-Gitlab-Token。
 * - 未配置 secret 且 requireToken=false：放行（便于本地联调）
 * - 否则：收到的 token 必须等于配置的 secret
 * @param received 请求头里的 token
 * @param expected 配置的 secret
 * @param opts.requireToken 是否强制校验
 */
export const verifyToken = (
  received: string | undefined,
  expected: string | undefined,
  opts: { requireToken?: boolean } = {},
): boolean => {
  const { requireToken = true } = opts
  if (!expected) return !requireToken
  if (!received) return false
  return received === expected
}
