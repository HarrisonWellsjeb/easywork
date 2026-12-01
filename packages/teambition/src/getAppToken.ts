import { API_BASE, getTeambitionCredentials } from './config'

export interface AppTokenResult {
  /** 后续所有接口统一使用的请求头值 */
  appToken: string
  /** 到期时间，单位 s */
  expire: number
}

/**
 * 获取应用授权 Token。
 * @returns { appToken, expire }
 */
export const getAppToken = async (): Promise<AppTokenResult> => {
  const { APP_ID, APP_SECRET } = getTeambitionCredentials()
  if (!APP_ID || !APP_SECRET) {
    throw new Error(
      '缺少 teambition 凭证（APP_ID/APP_SECRET）。请配置 YQ_WORKFLOW_CONFIG 或填写 ~/.yq-workflow/secrets.json 的 teambition 段。',
    )
  }

  const res = await fetch(`${API_BASE}/appToken`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ appId: APP_ID, appSecret: APP_SECRET }),
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`获取应用授权 Token 失败：${res.status} ${res.statusText} - ${text}`)
  }

  const data = (await res.json()) as { appToken?: string; expire?: number }
  const appToken = data?.appToken
  const expire = data?.expire ?? 0
  if (!appToken) {
    throw new Error('获取应用授权 Token 失败：响应缺少 appToken')
  }
  return { appToken, expire }
}
