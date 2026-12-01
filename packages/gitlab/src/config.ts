import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { readUserTokenFile, writeUserTokenFile, sectionString } from '@easywork/shared'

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

const ENV_FILE = (): string | undefined => process.env.YQ_WORKFLOW_CONFIG || process.env.GW_CONFIG

/**
 * 读取凭证(三层:YQ_WORKFLOW_CONFIG/GW_CONFIG → user-token.json → ~/.yq-workflow/secrets.json)。
 * user-token.json 路径由 @easywork/shared 统一（新 ~/.easywork 优先，回退旧 ~/.yq-workflow，只读兼容）。
 * secrets.json 为服务侧（webhook/CI）旧运维惯例，路径保持不动。
 */
function readRaw(): Record<string, unknown> | null {
  const envFile = ENV_FILE()
  if (envFile && existsSync(envFile)) {
    try {
      const raw = JSON.parse(readFileSync(envFile, 'utf8'))
      if (raw && typeof raw === 'object') return raw as Record<string, unknown>
    } catch {
      // 损坏则继续下一候选
    }
  }
  const userToken = readUserTokenFile()
  if (userToken) return userToken
  const secretsFile = join(homedir(), '.yq-workflow', 'secrets.json')
  if (existsSync(secretsFile)) {
    try {
      const raw = JSON.parse(readFileSync(secretsFile, 'utf8'))
      if (raw && typeof raw === 'object') return raw as Record<string, unknown>
    } catch {
      // 损坏返回 null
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
  // 地址优先级：凭证文件（API_BASE/apiBase）→ 用户级 appConfig（~/.easywork/config.json）。
  // 均缺失时报错（内网地址不再硬编码进代码，值维护在公司内部文档）
  const rawApiBase = gl.API_BASE ? String(gl.API_BASE) : gl.apiBase ? String(gl.apiBase) : ''
  const fallbackApiBase = sectionString('gitlab', 'apiBase')
  if (!rawApiBase && !fallbackApiBase) {
    throw new Error(
      '未配置 GitLab API 地址：请让凭证文件 gitlab 段带 API_BASE，或按内部文档《Teambition/GitLab/Figma/钉钉 oauth 鉴权文档》在 ~/.easywork/config.json 填写 gitlab.apiBase',
    )
  }
  const base = rawApiBase || fallbackApiBase
  // apiBase 可能只含 host（如 http://<gitlab-host>），自动补 /api/v4 后缀
  const apiBase = base.endsWith('/api/v4') ? base : `${base}/api/v4`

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
          // 更新本地文件（写新路径 ~/.easywork；读来源可为旧路径，刷新一次即完成迁移）
          const updated = {
            ...raw,
            gitlab: {
              ...gl,
              accessToken: data.accessToken,
              expireAt: Date.now() + (data.expiresIn ?? 7200) * 1000,
            },
          }
          cached = updated
          writeUserTokenFile(updated)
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
