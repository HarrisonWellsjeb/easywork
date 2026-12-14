import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { secretsFile } from '@easywork/shared'
import type { MailerConfig } from './service/mailer'

export interface StatusNames {
  defect?: string
  task?: string
  /** 提交 MR 后任务流转到的状态名（如「阻塞」） */
  blocked?: string
}

export interface WebhookConfig {
  port: number
  requireToken: boolean
  statusNames: Required<Omit<StatusNames, 'blocked'>> & StatusNames
  /** 按 projectId 覆盖状态名映射（键为 Teambition projectId），缺省字段回退全局 statusNames */
  statusNamesByProject?: Record<string, StatusNames>
  tfsUpdateNote: string
  /** 幂等记录文件路径 */
  processedFile: string
  gitlab: { webhookSecret?: string }
  teambition: { APP_ID: string; APP_SECRET: string; ORG_ID: string; OPERATOR_ID?: string }
  email?: MailerConfig
  /** 轮询间隔（毫秒），默认 120000（2 分钟） */
  pollerIntervalMs: number
  /** 是否启用轮询通知，默认 true（无 email 配置时强制不启动） */
  pollerEnabled: boolean
}

const DEFAULTS = {
  port: 3000,
  requireToken: true,
  statusNames: { defect: '已修复未打包', task: '开发完成', blocked: '阻塞' },
  tfsUpdateNote: 'MR 已合并，自动流转',
  processedFile: fileURLToPath(new URL('../data/processed.json', import.meta.url)),
  pollerIntervalMs: 120000,
  pollerEnabled: true,
}

const DEFAULT_CONFIG_FILE = fileURLToPath(new URL('../config.local.json', import.meta.url))

/**
 * 读取并校验配置文件，合并默认值。
 * 配置文件查找顺序：显式传入 → EASYWORK_CONFIG → ~/.easywork/secrets.json → 项目级 config.local.json。
 * 显式指定的文件不存在时直接报错（配置错误应暴露，不静默回退）。
 *
 * 注意：读取到的配置文件路径会同步到 process.env.EASYWORK_CONFIG（若 env 未显式设置），
 * 确保 @easywork/teambition / @easywork/gitlab 的 loadSecrets 读到同一份凭证。
 * @param file 配置文件路径
 */
export const loadConfig = (file?: string): WebhookConfig => {
  const explicit = file || process.env.EASYWORK_CONFIG
  let cfgFile: string
  if (explicit) {
    cfgFile = explicit
    if (!existsSync(cfgFile)) {
      throw new Error(
        `配置文件不存在：${cfgFile}。请复制 config.example.json 为 config.local.json 并填写，或配置 EASYWORK_CONFIG / ~/.easywork/secrets.json。`,
      )
    }
  } else {
    cfgFile = existsSync(secretsFile()) ? secretsFile() : DEFAULT_CONFIG_FILE
    if (!existsSync(cfgFile)) {
      throw new Error(
        `配置文件不存在：${cfgFile}。请复制 config.example.json 为 config.local.json 并填写，或配置 EASYWORK_CONFIG / ~/.easywork/secrets.json。`,
      )
    }
  }
  const raw = JSON.parse(readFileSync(cfgFile, 'utf8')) as {
    port?: number
    requireToken?: boolean
    statusNames?: StatusNames
    statusNamesByProject?: Record<string, StatusNames>
    tfsUpdateNote?: string
    processedFile?: string
    teambition?: Record<string, string>
    gitlab?: Record<string, string>
    email?: Partial<MailerConfig>
    pollerIntervalMs?: number
    pollerEnabled?: boolean
  }
  const rawTb = (raw.teambition || {}) as Record<string, string>
  const rawGl = (raw.gitlab || {}) as Record<string, string>
  const rawEmail = raw.email

  // 让 openapi loadSecrets 读到同一份凭证文件（若 env 未显式设置）
  if (!process.env.EASYWORK_CONFIG) {
    process.env.EASYWORK_CONFIG = cfgFile
  }

  const cfg: WebhookConfig = {
    port: raw.port ?? DEFAULTS.port,
    requireToken: raw.requireToken ?? DEFAULTS.requireToken,
    statusNames: { ...DEFAULTS.statusNames, ...((raw.statusNames || {}) as StatusNames) },
    statusNamesByProject: raw.statusNamesByProject,
    tfsUpdateNote: raw.tfsUpdateNote ?? DEFAULTS.tfsUpdateNote,
    processedFile: raw.processedFile ?? DEFAULTS.processedFile,
    gitlab: { webhookSecret: rawGl.webhookSecret },
    teambition: {
      APP_ID: rawTb.APP_ID,
      APP_SECRET: rawTb.APP_SECRET,
      ORG_ID: rawTb.ORG_ID,
      OPERATOR_ID: rawTb.OPERATOR_ID,
    },
    email: rawEmail
      ? ({
          host: rawEmail.host,
          port: rawEmail.port,
          secure: rawEmail.secure,
          user: rawEmail.user,
          pass: rawEmail.pass,
          from: rawEmail.from,
        } as MailerConfig)
      : undefined,
    pollerIntervalMs: raw.pollerIntervalMs ?? DEFAULTS.pollerIntervalMs,
    pollerEnabled: raw.pollerEnabled ?? DEFAULTS.pollerEnabled,
  }

  validate(cfg)
  return cfg
}

const REQUIRED_TEAMBITTION = ['APP_ID', 'APP_SECRET', 'ORG_ID'] as const

const validate = (cfg: WebhookConfig): void => {
  const missing: string[] = []
  for (const k of REQUIRED_TEAMBITTION) {
    if (!cfg.teambition?.[k]) missing.push(`teambition.${k}`)
  }
  if (cfg.requireToken && !cfg.gitlab?.webhookSecret) {
    missing.push('gitlab.webhookSecret')
  }
  if (missing.length > 0) {
    throw new Error(`配置缺失：${missing.join('、')}`)
  }
}
