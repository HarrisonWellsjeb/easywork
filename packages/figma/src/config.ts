import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export interface FigmaConfig {
  TOKEN: string
}

const HOME_DIR = (): string => join(homedir(), '.yq-workflow')

/**
 * 读取凭证文件（~/.yq-workflow/user-token.json）。
 * 本包独立，内联读取逻辑（与 @easywork/gitlab 各自一份），仅提取 figma 段。
 */
function readRaw(): Record<string, unknown> | null {
  const f = join(HOME_DIR(), 'user-token.json')
  if (!existsSync(f)) return null
  try {
    const raw = JSON.parse(readFileSync(f, 'utf8'))
    if (raw && typeof raw === 'object') return raw as Record<string, unknown>
  } catch {
    // 解析失败返回 null
  }
  return null
}

let cached: Record<string, unknown> | null | undefined
function secrets(): Record<string, unknown> {
  if (cached === undefined) cached = readRaw()
  return cached ?? {}
}

const REFRESH_LEAD_MS = 60 * 1000

/**
 * 取 Figma client 配置。
 * 优先级：env FIGMA_TOKEN（CI/生产直连，不刷新）> user-token.json figma 段（OAuth，过期经 broker 刷新）。
 * @returns { TOKEN: string } TOKEN 为 access_token
 */
export async function getFigmaConfig(): Promise<FigmaConfig> {
  // env 直连路径（不刷新）
  const env = process.env.FIGMA_TOKEN
  if (env) return { TOKEN: env }

  const raw = secrets()
  const figma = (raw.figma ?? {}) as Record<string, unknown>
  const accessToken = String(figma.accessToken ?? '')
  const refreshToken = figma.refreshToken ? String(figma.refreshToken) : ''
  const expireAt = figma.expireAt ? Number(figma.expireAt) : 0
  const brokerUrl = raw.brokerUrl ? String(raw.brokerUrl) : ''

  // 有 refreshToken 且过期 → 经 broker 刷新
  if (refreshToken && expireAt && Date.now() >= expireAt - REFRESH_LEAD_MS) {
    if (!brokerUrl) {
      return { TOKEN: accessToken }
    }
    try {
      const res = await fetch(`${brokerUrl}/auth/figma/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          refreshToken,
          redirectUri: 'http://127.0.0.1:17381/callback',
        }),
      })
      if (res.ok) {
        const data = (await res.json()) as { accessToken?: string; expiresIn?: number }
        if (data.accessToken) {
          const updated = {
            ...raw,
            figma: {
              ...figma,
              accessToken: data.accessToken,
              expireAt: Date.now() + (data.expiresIn ?? 86400) * 1000,
            },
          }
          cached = updated
          const f = join(HOME_DIR(), 'user-token.json')
          if (existsSync(f)) {
            writeFileSync(f, JSON.stringify(updated, null, 2) + '\n', 'utf8')
          }
          return { TOKEN: data.accessToken }
        }
      }
    } catch {
      // 刷新失败，用旧 token
    }
  }

  return { TOKEN: accessToken }
}

/** 重置缓存（测试间隔离用）。 */
export function resetSecretsCache(): void {
  cached = undefined
}
