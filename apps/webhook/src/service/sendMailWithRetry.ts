import type { Mailer, SendMailOptions } from './mailer'
import type { Logger } from '../util/log'

export const MAIL_MAX_RETRIES = 3
export const DEFAULT_RETRY_DELAYS = [1000, 2000, 4000]

/**
 * 带重试的邮件发送。3 次全失败后抛出最后一个错误。
 * @param mailer 邮件发送器
 * @param opts 发送选项
 * @param log 可选日志
 * @param retryDelays 重试间隔（毫秒），默认 [1000, 2000, 4000]
 */
export const sendMailWithRetry = async (
  mailer: Mailer,
  opts: SendMailOptions,
  log?: Logger,
  retryDelays: number[] = DEFAULT_RETRY_DELAYS,
): Promise<void> => {
  let lastError: unknown
  for (let attempt = 1; attempt <= MAIL_MAX_RETRIES; attempt++) {
    try {
      await mailer.sendMail(opts)
      return
    } catch (err) {
      lastError = err
      if (attempt < MAIL_MAX_RETRIES) {
        const delay = retryDelays[attempt - 1] ?? retryDelays[retryDelays.length - 1] ?? 4000
        log?.warn?.('mail send failed, retrying', {
          attempt,
          delay,
          error: err instanceof Error ? err.message : String(err),
        })
        await new Promise((resolve) => setTimeout(resolve, delay))
      }
    }
  }
  throw lastError
}
