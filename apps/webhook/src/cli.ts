/**
 * config CLI — 全量配置管理工具（Docker 内运行）。
 *
 * 通过 wrapper 脚本 webhook-cli 使用：
 *   webhook-cli show
 *   webhook-cli get teambition.APP_ID
 *   webhook-cli set teambition.APP_ID xxx
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const DEFAULT_CONFIG_FILE = fileURLToPath(new URL('../config.local.json', import.meta.url))

/** 敏感字段脱敏显示。 */
const SENSITIVE_KEYS = new Set(['APP_SECRET', 'webhookSecret'])

const mask = (key: string, value: unknown): unknown => {
  if (SENSITIVE_KEYS.has(key) && typeof value === 'string' && value) {
    return value.slice(0, 4) + '****'
  }
  return value
}

/** 递归脱敏对象中的敏感字段。 */
const maskObject = (obj: unknown, key = ''): unknown => {
  if (obj === null || typeof obj !== 'object') return mask(key, obj)
  if (Array.isArray(obj)) return obj.map((v) => maskObject(v))
  const result: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    result[k] = maskObject(v, k)
  }
  return result
}

/** 读取原始 JSON 配置（不做默认值合并）。 */
const readRaw = (file: string): Record<string, unknown> => {
  if (!existsSync(file)) {
    throw new Error(`配置文件不存在：${file}`)
  }
  return JSON.parse(readFileSync(file, 'utf8'))
}

/** 写入 JSON 配置（保持 2 空格缩进）。 */
const writeRaw = (file: string, data: Record<string, unknown>): void => {
  writeFileSync(file, JSON.stringify(data, null, 2) + '\n')
}

/** 按 dot notation 取值。 */
const getByPath = (obj: Record<string, unknown>, path: string): unknown => {
  const parts = path.split('.')
  let cur: unknown = obj
  for (const p of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined
    cur = (cur as Record<string, unknown>)[p]
  }
  return cur
}

/** 按 dot notation 设值（自动创建中间对象）。 */
const setByPath = (obj: Record<string, unknown>, path: string, value: unknown): void => {
  const parts = path.split('.')
  let cur: Record<string, unknown> = obj
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i]
    if (cur[p] === undefined || cur[p] === null || typeof cur[p] !== 'object') {
      cur[p] = {}
    }
    cur = cur[p] as Record<string, unknown>
  }
  cur[parts[parts.length - 1]] = value
}

/** 将字符串自动转为合适的类型。 */
const parseValue = (raw: string): unknown => {
  if (raw === 'true') return true
  if (raw === 'false') return false
  if (/^\d+$/.test(raw)) return Number(raw)
  return raw
}

const usage = `
配置管理 CLI

命令：
  show                              显示全量配置（敏感字段脱敏）
  get <key>                         获取指定字段（dot notation，如 teambition.APP_ID）
  set <key> <value>                 设置指定字段（自动识别 boolean/number）
  init                              从模板初始化配置文件
  help                              显示此帮助

示例：
  show
  get teambition.APP_ID
  set teambition.APP_ID 69dc91520ff1806b7bb1bfbe
  set statusNames.defect 已修复未打包
  set requireToken false
`.trim()

const TEMPLATE: Record<string, unknown> = {
  port: 3000,
  requireToken: true,
  gitlab: { webhookSecret: '' },
  teambition: { APP_ID: '', APP_SECRET: '', ORG_ID: '', OPERATOR_ID: '' },
  statusNames: { defect: '已修复未打包', task: '开发完成' },
  tfsUpdateNote: 'MR 已合并，自动流转',
}

type Cmd = (args: string[], file: string) => void | Promise<void>

const cmds: Record<string, Cmd> = {
  show: (_args, file) => {
    const raw = readRaw(file)
    console.log(JSON.stringify(maskObject(raw), null, 2))
  },

  get: (args, file) => {
    const key = args[0]
    if (!key) {
      console.error('用法: get <key>')
      process.exit(1)
    }
    const raw = readRaw(file)
    const value = getByPath(raw, key)
    if (value === undefined) {
      console.error(`未找到: ${key}`)
      process.exit(1)
    }
    console.log(JSON.stringify(value, null, 2))
  },

  set: (args, file) => {
    const key = args[0]
    const rawValue = args.slice(1).join(' ')
    if (!key || !rawValue) {
      console.error('用法: set <key> <value>')
      process.exit(1)
    }
    const raw = readRaw(file)
    setByPath(raw, key, parseValue(rawValue))
    writeRaw(file, raw)
    console.log(`✓ ${key} 已更新`)
  },

  init: (_args, file) => {
    if (existsSync(file)) {
      console.error(`配置文件已存在：${file}`)
      process.exit(1)
    }
    writeRaw(file, TEMPLATE)
    console.log(`✓ 已创建 ${file}`)
  },

  help: () => console.log(usage),
}

const main = (): void => {
  const [cmd, ...args] = process.argv.slice(2)
  if (!cmd || cmd === 'help' || cmd === '-h' || cmd === '--help') {
    console.log(usage)
    return
  }
  const handler = cmds[cmd]
  if (!handler) {
    console.error(`未知命令: ${cmd}\n`)
    console.log(usage)
    process.exit(1)
  }
  const file = process.env.GW_CONFIG || process.env.YQ_WORKFLOW_CONFIG || DEFAULT_CONFIG_FILE
  try {
    handler(args, file)
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e))
    process.exit(1)
  }
}

main()
