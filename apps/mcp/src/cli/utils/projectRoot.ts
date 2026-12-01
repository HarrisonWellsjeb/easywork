import { existsSync } from 'node:fs'
import { dirname, resolve, join } from 'node:path'

/**
 * 从起点目录向上查找项目根（含 .git 文件或目录的目录）。
 * 优先使用注入的 YQ_PROJECT_ROOT 环境变量（MCP server spawn 时传 process.cwd()），其次 .git 查找。
 * @param start 起点目录（默认 process.cwd()）
 * @returns 项目根绝对路径
 */
export function resolveProjectRoot(start: string = process.cwd()): string {
  if (process.env.YQ_PROJECT_ROOT) {
    // YQ_PROJECT_ROOT 已是项目根（由 plugin 的 process.cwd() 注入）
    if (existsSync(join(process.env.YQ_PROJECT_ROOT, '.git'))) return process.env.YQ_PROJECT_ROOT
  }
  let dir = resolve(start)
  for (;;) {
    if (existsSync(join(dir, '.git'))) return dir
    const parent = dirname(dir)
    if (parent === dir) return resolve(start)
    dir = parent
  }
}

/**
 * workflow 目录：<项目根>/.yunqudev/workflow。
 * @param start 起点目录（默认 process.cwd()）
 */
export function resolveWorkflowRoot(start: string = process.cwd()): string {
  return join(resolveProjectRoot(start), '.yunqudev', 'workflow')
}

/**
 * 项目级缓存目录：<项目根>/.yunqudev/cache。
 * @param start 起点目录（默认 process.cwd()）
 */
export function resolveCacheDir(start: string = process.cwd()): string {
  return join(resolveProjectRoot(start), '.yunqudev', 'cache')
}

/**
 * 项目级 review 报告目录：<项目根>/.yunqudev/reviews。
 * review_save_report 落盘于此，commit_create / review_check_gate 从此读取最新报告。
 * @param start 起点目录（默认 process.cwd()）
 */
export function resolveReviewsDir(start: string = process.cwd()): string {
  return join(resolveProjectRoot(start), '.yunqudev', 'reviews')
}
