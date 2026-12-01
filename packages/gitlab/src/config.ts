import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export interface GitlabCredentials {
  TOKEN: string
  /** 可选,覆盖默认内网 API 地址 */
  API_BASE?: string
  /** GitLab webhook 校验 Secret(仅 webhook app 用) */
  webhookSecret?: string
}

export interface GitlabConfig {
  API_BASE: string
  TOKEN: string
}

const DEFAULT_API_BASE = 'http://10.0.0.110/api/v4'

const HOME_DIR = (): string => join(homedir(), '.yq-workflow')
const ENV_FILE = (): string | undefined => process.env.YQ_WORKFLOW_CONFIG || process.env.GW_CONFIG

/**
 * 读取凭证(三层:YQ_WORKFLOW_CONFIG/GW_CONFIG → ~/.yq-workflow/user-token.json → ~/.yq-workflow/secrets.json)。
 * user-token.json 优先(新格式，含 teambition/gitlab 段);回退 secrets.json(旧格式)。
 * 本包独立,内联读取逻辑(与 @easywork/teambition 各自一份),仅提取 gitlab 段。
 */
function readRaw(): Record<string, unknown> | null {
  const candidates = [
    ENV_FILE(),
    join(HOME_DIR(), 'user-token.json'),
    join(HOME_DIR(), 'secrets.json'),
  ].filter(Boolean) as string[]
  for (const f of candidates) {
    if (!existsSync(f)) continue
    try {
      const raw = JSON.parse(readFileSync(f, 'utf8'))
      if (raw && typeof raw === 'object') return raw as Record<string, unknown>
    } catch {
      continue
    }
  }
  return null
}

let cached: Record<string, unknown> | null | undefined
function secrets(): Record<string, unknown> {
  if (cached === undefined) cached = readRaw()
  return cached ?? {}
}

/** 取 gitlab 凭证段(兼容：user-token.json 的 accessToken/secrets.json 的 TOKEN)。 */
export function getGitlabCredentials(): GitlabCredentials {
  const gl = (secrets().gitlab ?? {}) as Record<string, unknown>
  const rawApiBase = gl.API_BASE ? String(gl.API_BASE) : gl.apiBase ? String(gl.apiBase) : undefined
  return {
    TOKEN: String(gl.TOKEN ?? gl.token ?? gl.accessToken ?? ''),
    API_BASE: rawApiBase?.endsWith('/api/v4')
      ? rawApiBase
      : rawApiBase
        ? `${rawApiBase}/api/v4`
        : undefined,
    webhookSecret: gl.webhookSecret ? String(gl.webhookSecret) : undefined,
  }
}

const REFRESH_LEAD_MS = 60 * 1000

/**
 * 取 gitlab client 配置。
 * user-token.json 有 refreshToken 且过期时，自动经 broker 刷新并更新本地文件。
 * 无 refreshToken（旧 secrets.json 模式）直接返回，不刷新。
 */
export async function getGitlabConfig(): Promise<GitlabConfig> {
  const raw = secrets()
  const gl = (raw.gitlab ?? {}) as Record<string, unknown>
  const accessToken = String(gl.TOKEN ?? gl.token ?? gl.accessToken ?? '')
  const rawApiBase = gl.API_BASE
    ? String(gl.API_BASE)
    : gl.apiBase
      ? String(gl.apiBase)
      : DEFAULT_API_BASE
  // apiBase 可能只含 host（如 http://10.0.0.110），自动补 /api/v4 后缀
  const apiBase = rawApiBase.endsWith('/api/v4') ? rawApiBase : `${rawApiBase}/api/v4`

  const refreshToken = gl.refreshToken ? String(gl.refreshToken) : ''
  const expireAt = gl.expireAt ? Number(gl.expireAt) : 0
  const brokerUrl = raw.brokerUrl ? String(raw.brokerUrl) : ''

  // 有 refreshToken 且过期 → 经 broker 刷新
  if (refreshToken && expireAt && Date.now() >= expireAt - REFRESH_LEAD_MS) {
    if (!brokerUrl) {
      return { API_BASE: apiBase, TOKEN: accessToken }
    }
    try {
      const res = await fetch(`${brokerUrl}/auth/gitlab/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          refreshToken,
          redirectUri: 'http://127.0.0.1:8765/callback',
        }),
      })
      if (res.ok) {
        const data = (await res.json()) as { accessToken?: string; expiresIn?: number }
        if (data.accessToken) {
          // 更新本地文件
          const updated = {
            ...raw,
            gitlab: {
              ...gl,
              accessToken: data.accessToken,
              expireAt: Date.now() + (data.expiresIn ?? 7200) * 1000,
            },
          }
          cached = updated
          const f = join(homedir(), '.yq-workflow', 'user-token.json')
          if (existsSync(f)) {
            writeFileSync(f, JSON.stringify(updated, null, 2) + '\n', 'utf8')
          }
          return { API_BASE: apiBase, TOKEN: data.accessToken }
        }
      }
    } catch {
      // 刷新失败，用旧 token（可能已过期，API 调用会报错）
    }
  }

  return { API_BASE: apiBase, TOKEN: accessToken }
}

/** 重置缓存(测试间隔离用)。 */
export function resetSecretsCache(): void {
  cached = undefined
}
