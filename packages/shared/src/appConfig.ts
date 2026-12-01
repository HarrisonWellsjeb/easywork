/**
 * easywork 应用鉴权配置（appConfig）——broker 地址与各平台 OAuth client id/appKey。
 *
 * 这些值不进代码仓库（repo 公开，内网地址与 client id 集中维护在公司内部文档），
 * 运行时按以下优先级读取：
 *   1. EASYWORK_CONFIG 环境变量指定的 JSON 文件路径（CI/特殊环境）
 *   2. ~/.easywork/config.json（用户按内部文档一次性配置）
 *
 * 值清单与配置指引见内部文档《Teambition/GitLab/Figma/钉钉 oauth 鉴权文档》。
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { easyworkHome } from './paths'

/** 应用鉴权配置结构（各段对应平台 OAuth client 标识与地址）。 */
export interface EasyworkAppConfig {
  /** OAuth broker 地址（token 兑换/刷新服务，内网） */
  brokerUrl: string
  /** Teambition 段 */
  teambition: {
    /** Teambition 应用 ID（SSO 授权用） */
    appId: string
    /** 组织 ID（X-Tenant-Id 头用） */
    orgId: string
  }
  /** GitLab 段 */
  gitlab: {
    /** GitLab OAuth 应用 ID */
    appId: string
    /** GitLab 实例地址（如 http://<gitlab-host>，自动补 /api/v4） */
    apiBase: string
  }
  /** Figma 段 */
  figma: {
    /** Figma OAuth 应用 client_id */
    appId: string
  }
  /** 钉钉段 */
  dingtalk: {
    /** 钉钉应用 AppKey */
    appKey: string
  }
}

/** 配置缺失时的统一指引文案（附完整 JSON 骨架）。 */
export const APP_CONFIG_GUIDE = [
  '缺少鉴权配置（broker 地址与各平台 OAuth 应用 ID）。',
  '请按公司内部文档《Teambition/GitLab/Figma/钉钉 oauth 鉴权文档》创建 ~/.easywork/config.json：',
  '',
  '{',
  '  "brokerUrl": "<见内部文档>",',
  '  "teambition": { "appId": "<见内部文档>", "orgId": "<见内部文档>" },',
  '  "gitlab": { "appId": "<见内部文档>", "apiBase": "<见内部文档>" },',
  '  "figma": { "appId": "<见内部文档>" },',
  '  "dingtalk": { "appKey": "<见内部文档>" }',
  '}',
  '',
  '（也可用 EASYWORK_CONFIG 环境变量指定配置文件路径）',
].join('\n')

/** 配置文件路径：EASYWORK_CONFIG env → ~/.easywork/config.json。 */
export function appConfigFile(): string {
  return process.env.EASYWORK_CONFIG || join(easyworkHome(), 'config.json')
}

/**
 * 读取应用鉴权配置；未配置或损坏返回 null（调用方用 requireAppConfig 拿指引报错）。
 */
export function readAppConfig(): EasyworkAppConfig | null {
  const f = appConfigFile()
  if (!existsSync(f)) return null
  try {
    const raw = JSON.parse(readFileSync(f, 'utf8'))
    if (raw && typeof raw === 'object') return raw as EasyworkAppConfig
  } catch {
    // 损坏视为未配置
  }
  return null
}

/**
 * 读取应用鉴权配置；缺失抛错并附完整配置指引（内部文档路径 + JSON 骨架）。
 * login 类 CLI 在启动时调用。
 */
export function requireAppConfig(): EasyworkAppConfig {
  const c = readAppConfig()
  if (!c) throw new Error(APP_CONFIG_GUIDE)
  return c
}

/** 取配置中某段的字符串字段（缺失返回空串，调用方自行校验）。 */
export function sectionString(section: string, key: string): string {
  const c = readAppConfig() as unknown as Record<string, Record<string, unknown>> | null
  const v = c?.[section]?.[key]
  return v === undefined || v === null ? '' : String(v)
}
