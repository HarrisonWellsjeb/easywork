import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export interface TeambitionCredentials {
  APP_ID: string
  APP_SECRET: string
  ORG_ID: string
  OPERATOR_ID: string
}

/** Teambition Open API 固定前缀。 */
export const API_BASE = 'https://open.teambition.com/api'

const HOME_FILE = (): string => join(homedir(), '.yq-workflow', 'secrets.json')
const ENV_FILE = (): string | undefined => process.env.YQ_WORKFLOW_CONFIG || process.env.GW_CONFIG

/**
 * 读取整份 secrets(三层:YQ_WORKFLOW_CONFIG/GW_CONFIG → ~/.yq-workflow/secrets.json)。
 * 本包独立,内联读取逻辑(与 @easywork/gitlab 各自一份),仅提取 teambition 段。
 */
function readRaw(): Record<string, unknown> | null {
  const candidates = [ENV_FILE(), HOME_FILE()].filter(Boolean) as string[]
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

/** 取 teambition 凭证(缓存;改 secrets 后重启进程生效)。 */
export function getTeambitionCredentials(): TeambitionCredentials {
  const tb = (secrets().teambition ?? {}) as Record<string, unknown>
  return {
    APP_ID: String(tb.APP_ID ?? ''),
    APP_SECRET: String(tb.APP_SECRET ?? ''),
    ORG_ID: String(tb.ORG_ID ?? ''),
    OPERATOR_ID: String(tb.OPERATOR_ID ?? ''),
  }
}

/** 重置缓存(测试间隔离用)。 */
export function resetSecretsCache(): void {
  cached = undefined
}
