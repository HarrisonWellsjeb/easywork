/**
 * downloadTbFiles — 下载 Teambition 任务富文本中的附件与图片到本地。
 *
 * 数据源：富文本渲染接口（getRtfRender）返回的 rtfValueToken.attachments（OSS 签名链接），
 * 覆盖任务描述（note）与 rtf 类型自定义字段（需求描述/缺陷原因等）里的内联图片与文件附件。
 * 默认拉取全部富文本字段；可用 fields 指定；落盘目录可用 dir 指定。
 */
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { getTaskDetail, getRtfRender, downloadRtfAttachments } from '@easywork/teambition'
import { resolveWorkflowRoot } from '../utils/projectRoot'

/** downloadTbFiles options。 */
export interface DownloadTbFilesOptions {
  /** 必填。任务短编号（形如 LTNQ-19995） */
  task: string
  /** 可选。逗号分隔的富文本字段（note / cf:<cfId> / 裸 cfId 自动补前缀）；缺省拉取 note + 全部 rtf 自定义字段 */
  fields?: string
  /** 可选。落盘目录；缺省 <项目根>/.yunqudev/workflow/<task>/files */
  dir?: string
}

/** 单字段下载结果（downloadTbFiles 返回的逐字段汇总）。 */
export interface DownloadTbFilesResult {
  taskId: string
  dir: string
  /** 请求过的富文本字段（归一化后） */
  fields: string[]
  /** 成功项：绝对路径 + 字节数 + 来源字段 */
  downloaded: Array<{ file: string; bytes: number; field: string }>
  /** 失败项：文件名 + 原因 + 来源字段 */
  failed: Array<{ file: string; reason: string; field: string }>
  /** 跳过项：字段 + 原因（渲染接口无内容等） */
  skipped: Array<{ field: string; reason: string }>
}

/**
 * 归一化字段列表：显式 fields 补 cf: 前缀（note 除外）；未指定时取 note + 全部 rtf 自定义字段。
 * @param fieldsRaw 用户传入的 fields（未传为 undefined）
 * @param customfields 任务详情里的自定义字段
 */
export const resolveFields = (
  fieldsRaw: string | undefined,
  customfields: Array<{ cfId?: string; type?: string }>,
): string[] => {
  if (fieldsRaw !== undefined && fieldsRaw !== null && String(fieldsRaw).trim() !== '') {
    return String(fieldsRaw)
      .split(',')
      .map((f) => f.trim())
      .filter(Boolean)
      .map((f) => (f === 'note' || f.startsWith('cf:') ? f : `cf:${f}`))
  }
  const rtfFields = customfields
    .filter((f) => f.type === 'rtf' && f.cfId)
    .map((f) => `cf:${f.cfId}`)
  return ['note', ...rtfFields]
}

/**
 * 下载任务富文本附件：查任务详情 → 解析 rtf 字段清单 → 逐字段调渲染接口并下载附件。
 * 过程信息走 stderr；结果以返回值交给域层。
 * @param options 见 DownloadTbFilesOptions
 * @returns 逐字段下载汇总（downloaded/failed/skipped）
 */
export async function downloadTbFiles(
  options: DownloadTbFilesOptions,
): Promise<DownloadTbFilesResult> {
  const task = String(options.task ?? '').trim()
  if (!task) {
    throw new Error('缺少必填参数：task（任务短编号，形如 LTNQ-19995）')
  }

  // 1. 查任务详情拿 taskId 与自定义字段
  const detail = (await getTaskDetail(task)) as { result?: Record<string, unknown>[] }
  const task0 = detail?.result?.[0]
  if (!task0?.taskId) {
    throw new Error(`未命中任务：${task}`)
  }
  const taskId = String(task0.taskId)
  const customfields = (task0.customfields ?? []) as Array<{ cfId?: string; type?: string }>

  const fields = resolveFields(options.fields, customfields)
  const dir = options.dir ? resolve(options.dir) : resolve(resolveWorkflowRoot(), task, 'files')
  console.error(`taskId : ${taskId}`)
  console.error(`字段   : ${fields.join(', ')}`)
  mkdirSync(dir, { recursive: true })

  // 2. 逐字段：渲染接口拿 rtfValueToken → 下载 attachments（顺序执行，字段间互不依赖失败面小）
  const result: DownloadTbFilesResult = {
    taskId,
    dir,
    fields,
    downloaded: [],
    failed: [],
    skipped: [],
  }
  // 跨字段共享文件名去重集：多字段落同一目录，避免同名覆盖
  const usedNames = new Set<string>()
  for (const field of fields) {
    const entry = await getRtfRender(taskId, field)
    if (!entry?.rtfValueToken) {
      result.skipped.push({ field, reason: '渲染接口无内容' })
      continue
    }
    const report = await downloadRtfAttachments(entry, dir, fetch, usedNames)
    for (const d of report.downloaded) result.downloaded.push({ ...d, field })
    for (const f of report.failed) result.failed.push({ ...f, field })
  }

  console.error(
    `已下载 ${result.downloaded.length} 个文件 → ${dir}` +
      (result.failed.length ? `（失败 ${result.failed.length}）` : '') +
      (result.skipped.length ? `（无内容字段 ${result.skipped.length}）` : ''),
  )
  return result
}
