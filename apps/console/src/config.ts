import { fileURLToPath } from 'node:url'

export type Visibility = 'internal' | 'public'

export interface HubConfig {
  port: number
  /** 上报鉴权 Bearer token；未配置时写入端点整体禁用（读端不受影响，token 可随时撤销） */
  uploadToken?: string
  /** 数据目录：SQLite 库文件（e2e-hub.db）与附件落盘（attachments/）都在其下 */
  dataDir: string
  /** 是否开放匿名公网读：true 时无 token 请求只能看到 visibility=public 的数据 */
  publicRead: boolean
  /** 匿名全量读：true（E2E_PUBLIC_READ=all）时无 token 请求看到全部数据，不做 visibility 过滤 */
  readAll: boolean
  /** CORS 允许来源列表（E2E_CORS_ORIGINS 逗号分隔），空数组 = 不输出 CORS 头 */
  corsOrigins: string[]
  /** 单附件大小上限（MB） */
  maxAttachmentMb: number
  /**
   * 缺陷链接兜底模板：上报 defect 缺 url 但有 tbTaskId 时按模板合成链接。
   * 占位符 {tbTaskId} {shortId}；置空串禁用兜底。默认 TB 云标准任务 URL。
   */
  defectUrlTemplate: string
}

const DEFAULTS = {
  port: 3100,
  dataDir: fileURLToPath(new URL('../data/', import.meta.url)),
  publicRead: false,
  readAll: false,
  corsOrigins: [] as string[],
  maxAttachmentMb: 200,
  defectUrlTemplate: 'https://tocs.teambition.net/task/{tbTaskId}',
}

const parseBool = (raw: string, name: string): boolean => {
  const v = raw.trim().toLowerCase()
  if (v === '1' || v === 'true') return true
  if (v === '0' || v === 'false' || v === '') return false
  throw new Error(`E2E_HUB 配置错误：${name} 只接受 1/true/0/false，收到 "${raw}"`)
}

const parseInt_ = (raw: string, name: string): number => {
  const v = Number(raw)
  if (!Number.isInteger(v) || v <= 0) {
    throw new Error(`E2E_HUB 配置错误：${name} 必须是正整数，收到 "${raw}"`)
  }
  return v
}

/**
 * 从环境变量加载 hub 配置并合并默认值。配置非法直接抛错（fail-fast，不静默回退）。
 * @param env 环境变量源（默认 process.env，测试注入）
 */
export const loadHubConfig = (env: NodeJS.ProcessEnv = process.env): HubConfig => {
  const cfg: HubConfig = { ...DEFAULTS, dataDir: DEFAULTS.dataDir }

  if (env.PORT) cfg.port = parseInt_(env.PORT, 'PORT')
  if (env.E2E_UPLOAD_TOKEN) cfg.uploadToken = env.E2E_UPLOAD_TOKEN.trim()
  if (env.E2E_DATA_DIR) cfg.dataDir = env.E2E_DATA_DIR
  if (env.E2E_PUBLIC_READ !== undefined) {
    if (env.E2E_PUBLIC_READ.trim().toLowerCase() === 'all') {
      cfg.publicRead = true
      cfg.readAll = true
    } else {
      cfg.publicRead = parseBool(env.E2E_PUBLIC_READ, 'E2E_PUBLIC_READ')
    }
  }
  if (env.E2E_CORS_ORIGINS !== undefined) {
    cfg.corsOrigins = env.E2E_CORS_ORIGINS.split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  }
  if (env.E2E_MAX_ATTACHMENT_MB) {
    cfg.maxAttachmentMb = parseInt_(env.E2E_MAX_ATTACHMENT_MB, 'E2E_MAX_ATTACHMENT_MB')
  }
  if (env.E2E_DEFECT_URL_TEMPLATE !== undefined)
    cfg.defectUrlTemplate = env.E2E_DEFECT_URL_TEMPLATE.trim()

  return cfg
}
