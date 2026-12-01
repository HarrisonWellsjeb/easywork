import { getUserToken, saveUserToken } from './userToken'

const REFRESH_LEAD_MS = 60 * 1000

/**
 * 获取当前有效的 appToken。
 * 命中本地缓存（未过期）直接返回；过期时调 broker GET /auth/appToken 拿新的并更新本地文件。
 * @returns appToken
 * @throws 若未登录（无 user-token.json）或 broker 获取失败
 */
export const getToken = async (): Promise<string> => {
  const token = getUserToken()
  if (!token) {
    throw new Error(
      '未登录 Teambition。请在 opencode 中调 yunqudev_login 工具，或运行 devFlow login。',
    )
  }

  const now = Date.now()
  if (now < token.teambition.appTokenExpireAt - REFRESH_LEAD_MS) {
    return token.teambition.appToken
  }

  // 过期：从 broker 拿新 appToken
  const res = await fetch(`${token.brokerUrl}/auth/appToken`)
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`获取 appToken 失败：${res.status} ${res.statusText} - ${text}`)
  }
  const data = (await res.json()) as { appToken?: string; expire?: number }
  if (!data.appToken) throw new Error('获取 appToken 失败：响应缺少 appToken')

  // 更新本地文件
  saveUserToken({
    ...token,
    teambition: {
      ...token.teambition,
      appToken: data.appToken,
      appTokenExpireAt: Date.now() + (data.expire ?? 7200) * 1000,
    },
  })

  return data.appToken
}
