/**
 * gen-tool-docs.ts — 从 MCP 域工具源码生成文档页「工具详情」数据。
 *
 * 原理：以 stub server 依次调用 8 个 register*Tools，捕获 registerTool 的
 * description 与 inputSchema（ZodRawShape），对每个 zod 字段做类型内省，
 * 产出 apps/site/src/generated/tool-details.json（按域分组，域顺序与
 * server.ts 注册顺序一致）。
 *
 * 用法：pnpm -w exec tsx apps/mcp/scripts/gen-tool-docs.ts（site prebuild/predev 调用）。
 * 过程信息走 stderr，结果统计走 stdout。
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'

import { registerDingTalkTools } from '../src/domains/dingtalk'
import { registerE2eTools } from '../src/domains/e2e'
import { registerFigmaTools } from '../src/domains/figma'
import { registerGitLabTools } from '../src/domains/gitlab'
import { registerGuideTools } from '../src/domains/guide'
import { registerOpsTools } from '../src/domains/ops'
import { registerReviewTools } from '../src/domains/review'
import { registerTeambitionTools } from '../src/domains/teambition'

type ParamDoc = { name: string; type: string; required: boolean; description?: string }
type ToolDoc = { name: string; description: string; params: ParamDoc[] }
type DomainDoc = Record<string, ToolDoc[]>

/**
 * zod v3 内部 _def 的只读形状（边界约定）。
 * 已知且稳定的三方库内部结构，运行时校验无意义——仅声明反射所需字段。
 */
interface ZodLikeDef {
  typeName?: string
  description?: string
  innerType?: unknown
  type?: unknown
  schema?: unknown
  values?: unknown
  options?: unknown
  value?: unknown
}

/** 唯一反射边界：普通对象/含 _def 的 zod 字段 → ZodLikeDef，其余为空 def。 */
function defOf(field: unknown): ZodLikeDef {
  if (field !== null && typeof field === 'object' && '_def' in field) {
    const def = (field as { _def?: unknown })._def
    if (def !== null && typeof def === 'object') return def as ZodLikeDef
  }
  return {}
}

function typeName(field: unknown): string {
  return typeof defOf(field).typeName === 'string' ? String(defOf(field).typeName) : ''
}

const WRAPPER_TYPES: Record<string, true> = {
  ZodOptional: true,
  ZodNullable: true,
  ZodDefault: true,
}
const UNION_TYPES: Record<string, true> = {
  ZodUnion: true,
  ZodDiscriminatedUnion: true,
}

/** 包装层（optional/nullable/default/effects）的下一层字段。 */
function innerOf(field: unknown): unknown {
  const def = defOf(field)
  if (def.innerType !== undefined) return def.innerType
  if (def.schema !== undefined) return def.schema // ZodEffects
  if (def.type !== undefined) return def.type // ZodArray
  return undefined
}

/** zod v3 字段 → 类型标签；逐层解包包装类型。 */
function typeLabel(field: unknown, seen = 0): string {
  if (seen > 8) return 'unknown'
  const def = defOf(field)
  switch (typeName(field)) {
    case 'ZodString':
      return 'string'
    case 'ZodNumber':
      return 'number'
    case 'ZodBoolean':
      return 'boolean'
    case 'ZodEnum': {
      const values = Array.isArray(def.values) ? (def.values as unknown[]) : []
      return values.map((v) => JSON.stringify(v)).join(' | ') || 'enum'
    }
    case 'ZodNativeEnum':
      return 'enum'
    case 'ZodLiteral':
      return JSON.stringify(def.value)
    case 'ZodArray':
      return `${typeLabel(def.type, seen + 1)}[]`
    case 'ZodObject':
      return 'object'
    case 'ZodRecord':
      return 'record'
    case 'ZodUnion':
    case 'ZodDiscriminatedUnion': {
      const options = Array.isArray(def.options) ? (def.options as unknown[]) : []
      return options.map((o) => typeLabel(o, seen + 1)).join(' | ')
    }
    default:
      if (WRAPPER_TYPES[typeName(field)] || typeName(field) === 'ZodEffects') {
        return typeLabel(innerOf(field), seen + 1)
      }
      return typeName(field).replace(/^Zod/, '').toLowerCase() || 'unknown'
  }
}

/** 字段 required 判定：顶层为 optional/nullable/default 即可选。 */
function isRequired(field: unknown): boolean {
  return !WRAPPER_TYPES[typeName(field)]
}

/** 字段 description：describe 可能挂在解包前或后，逐层取第一个非空。 */
function fieldDescription(field: unknown, seen = 0): string | undefined {
  if (seen > 8) return undefined
  if (field !== null && typeof field === 'object' && 'description' in field) {
    const d = (field as { description?: unknown }).description
    if (typeof d === 'string' && d !== '') return d
  }
  if (UNION_TYPES[typeName(field)]) return undefined
  const inner = innerOf(field)
  return inner !== undefined ? fieldDescription(inner, seen + 1) : undefined
}

function describeParam(name: string, field: unknown): ParamDoc {
  return {
    name,
    type: typeLabel(field),
    required: isRequired(field),
    description: fieldDescription(field),
  }
}

/**
 * 以 stub server 捕获一个域的全部 registerTool 元数据。
 * stub 只实现 registerTool/registerResource 的反射所需形状，运行时以类型断言过 McpServer 边界。
 */
function capture(register: (server: McpServer) => void): ToolDoc[] {
  const tools: ToolDoc[] = []
  const stub = {
    registerTool(
      name: string,
      cfg: { description?: string; inputSchema?: Record<string, unknown> },
    ) {
      tools.push({
        name,
        description: cfg.description ?? '',
        params: Object.entries(cfg.inputSchema ?? {}).map(([k, v]) => describeParam(k, v)),
      })
    },
    registerResource() {},
  }
  register(stub as unknown as McpServer)
  return tools
}

const __dirname = dirname(fileURLToPath(import.meta.url))
const outPath = join(__dirname, '..', '..', 'site', 'src', 'generated', 'tool-details.json')

const DOMAINS: Array<{ key: string; register: (server: McpServer) => void }> = [
  { key: 'teambition', register: registerTeambitionTools },
  { key: 'gitlab', register: registerGitLabTools },
  { key: 'review', register: registerReviewTools },
  { key: 'figma', register: registerFigmaTools },
  { key: 'dingtalk', register: registerDingTalkTools },
  { key: 'ops', register: registerOpsTools },
  { key: 'e2e', register: registerE2eTools },
  { key: 'guide', register: registerGuideTools },
]

const doc: DomainDoc = {}
let total = 0
for (const d of DOMAINS) {
  const tools = capture(d.register)
  doc[d.key] = tools
  total += tools.length
}

mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, `${JSON.stringify(doc, null, 2)}\n`)
console.log(`gen-tool-docs: ${total} tools across ${DOMAINS.length} domains -> ${outPath}`)
console.error(
  Object.entries(doc)
    .map(([k, v]) => `${k}=${v.length}`)
    .join(' '),
)
