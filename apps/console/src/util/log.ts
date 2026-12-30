import { stdout } from 'node:process'

export interface Logger {
  info: (msg: string, data?: Record<string, unknown>) => void
  warn: (msg: string, data?: Record<string, unknown>) => void
  error: (msg: string, data?: Record<string, unknown>) => void
}

/**
 * 创建结构化日志器。每条日志输出一行 JSON 到 write 流（默认 stdout）。
 * @param opts.write 自定义输出流（测试注入）
 */
export const createLog = (opts: { write?: (s: string) => void } = {}): Logger => {
  const write = opts.write || ((s) => stdout.write(s))
  const emit = (level: string, msg: string, data: Record<string, unknown> = {}) => {
    write(JSON.stringify({ level, msg, ...data }) + '\n')
  }
  return {
    info: (msg, data = {}) => emit('info', msg, data),
    warn: (msg, data = {}) => emit('warn', msg, data),
    error: (msg, data = {}) => emit('error', msg, data),
  }
}
