import nodemailer, { type Transporter } from 'nodemailer'

export interface MailerConfig {
  host: string
  port: number
  secure: boolean
  user: string
  pass: string
  from: string
}

export interface SendMailOptions {
  to: string[]
  cc?: string[]
  subject: string
  html: string
}

export interface Mailer {
  /** 发送邮件。失败时抛错，由调用方处理。 */
  sendMail: (opts: SendMailOptions) => Promise<void>
}

export interface MailerDeps {
  /** 测试注入自定义发送实现；缺省用 nodemailer SMTP transporter。 */
  sendMail?: (rawOpts: {
    from: string
    to: string
    cc?: string
    subject: string
    html: string
  }) => Promise<void>
}

/**
 * 创建 mailer。生产用 nodemailer 创建 SMTP transporter；测试用 deps.sendMail 注入。
 * @param cfg SMTP 配置
 * @param deps 可选注入
 */
export const createMailer = (cfg: MailerConfig, deps: MailerDeps = {}): Mailer => {
  let transporter: Transporter | null = null
  const getTransporter = (): Transporter => {
    if (!transporter) {
      transporter = nodemailer.createTransport({
        host: cfg.host,
        port: cfg.port,
        secure: cfg.secure,
        auth: { user: cfg.user, pass: cfg.pass },
      })
    }
    return transporter
  }

  return {
    sendMail: async (opts) => {
      const raw = {
        from: cfg.from,
        to: opts.to.join(','),
        ...(opts.cc && opts.cc.length > 0 ? { cc: opts.cc.join(',') } : {}),
        subject: opts.subject,
        html: opts.html,
      }
      if (deps.sendMail) {
        await deps.sendMail(raw)
        return
      }
      await getTransporter().sendMail(raw)
    },
  }
}
