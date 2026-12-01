import { existsSync, readFileSync, writeFileSync, chmodSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'

/** Teambition 段（appId/orgId 非机密，写死在配置文件里）。 */
export interface TeambitionToken {
  /** 应用 ID（非机密，SSO URL 用） */
  appId: string
  /** 组织 ID（非机密，X-Tenant-Id 头用） */
  orgId: string
  /** 登录用户 ID（SSO 拿到，x-operator-id 头用） */
  userId: string
  /** 从 broker 拿的 appToken（调 /v3/ API 用） */
  appToken: string
  /** appToken 过期时间（ms timestamp） */
  appTokenExpireAt: number
}

/** 用户 token 文件结构（~/.yq-workflow/user-token.json）。 */
export interface UserTokenFile {
  /** OAuth Server 地址（如 http://10.0.0.119:3001） */
  brokerUrl: string
  /** Teambition 段 */
  teambition: TeambitionToken
}

const TOKEN_FILE = (): string => join(homedir(), '.yq-workflow', 'user-token.json')

/**
 * 读取用户 token 文件；不存在返回 null。
 */
export function getUserToken(): UserTokenFile | null {
  const f = TOKEN_FILE()
  if (!existsSync(f)) return null
  try {
    return JSON.parse(readFileSync(f, 'utf8')) as UserTokenFile
  } catch {
    return null
  }
}

/**
 * 写入用户 token 文件（权限 600）。
 */
export function saveUserToken(token: UserTokenFile): void {
  const f = TOKEN_FILE()
  mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, JSON.stringify(token, null, 2) + '\n', 'utf8')
  try {
    chmodSync(f, 0o600)
  } catch {
    // chmod 失败不阻断（Windows 不支持）
  }
}
