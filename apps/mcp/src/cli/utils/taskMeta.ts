/**
 * taskMeta — 任务文件路径统一管理。
 *
 * 机器数据(.json)收进 .meta/ 子目录，文档(.md)和其他文件保持顶层。
 * 统一入口避免散落的路径拼接遗漏。
 */
import { mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'

/** 机器数据子目录名。 */
export const META_DIR = '.meta'

/** 收进 .meta/ 的机器数据文件（与文档区分）。url-artifacts.json 暂留顶层（与 url-artifacts/ 目录配套）。 */
const META_FILES = new Set([
  'task.json',
  'parent-task.json',
  'branch.json',
  'progress.json',
  'mr.json',
])

/** 返回任务文件在任务目录下的路径：META_FILES 中的收进 .meta/，其余保持顶层。 */
export function taskFilePath(taskDir: string, filename: string): string {
  if (META_FILES.has(filename)) return resolve(taskDir, META_DIR, filename)
  return resolve(taskDir, filename)
}

/** 返回 .meta 子目录绝对路径。 */
export function metaDir(taskDir: string): string {
  return join(taskDir, META_DIR)
}

/** 确保 .meta 目录存在，返回其路径。 */
export function ensureMetaDir(taskDir: string): string {
  const dir = metaDir(taskDir)
  mkdirSync(dir, { recursive: true })
  return dir
}

/** 返回 reviews 子目录路径（<taskDir>/.meta/reviews）。 */
export function reviewsDir(taskDir: string): string {
  return join(metaDir(taskDir), 'reviews')
}

/** 确保 reviews 目录存在，返回其路径。 */
export function ensureReviewsDir(taskDir: string): string {
  const dir = reviewsDir(taskDir)
  mkdirSync(dir, { recursive: true })
  return dir
}
