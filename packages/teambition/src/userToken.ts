import { readUserTokenFile, writeUserTokenFile } from '@easywork/shared'

/** Teambition 段（appId/orgId 非机密，由 broker 下发写入）。 */
export interface TeambitionToken {
  /** 应用 ID（非机密，登录时由 broker 下发；请求时不需要） */
  appId?: string
  /** 组织 ID（非机密，X-Tenant-Id 头用） */
  orgId: string
  /** 登录用户 ID（SSO 拿到，x-operator-id 头用） */
  userId: string
  /** 从 broker 拿的 appToken（调 /v3/ API 用） */
  appToken: string
  /** appToken 过期时间（ms timestamp） */
  appTokenExpireAt: number
}

/** 用户 token 文件结构（~/.easywork/user-token.json）。 */
export interface UserTokenFile {
  /** OAuth Server 地址（broker，值见内部文档《Teambition/GitLab/Figma/钉钉 oauth 鉴权文档》） */
  brokerUrl: string
  /** Teambition 段 */
  teambition: TeambitionToken
}

/**
 * 读取用户 token 文件；不存在返回 null。
 * 路径策略由 @easywork/shared 统一：~/.easywork。
 */
export function getUserToken(): UserTokenFile | null {
  return (readUserTokenFile() as UserTokenFile | null) ?? null
}

/**
 * 写入用户 token 文件（权限 600）。
 */
export function saveUserToken(token: UserTokenFile): void {
  writeUserTokenFile(token as unknown as Record<string, unknown>)
}
