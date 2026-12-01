import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { createMailer, type MailerConfig } from '../src/service/mailer'

const cfg: MailerConfig = {
  host: 'smtp.example.com',
  port: 465,
  secure: true,
  user: 'sender@example.com',
  pass: 'pwd',
  from: 'GitLab <sender@example.com>',
}

test('createMailer 返回带 sendMail 的对象', () => {
  const m = createMailer(cfg)
  assert.equal(typeof m.sendMail, 'function')
})

test('sendMail 调用注入的 sendMail 实现', async () => {
  let called: Record<string, unknown> | null = null
  const m = createMailer(cfg, {
    sendMail: async (opts) => {
      called = opts as Record<string, unknown>
    },
  })
  await m.sendMail({
    to: ['a@b.com', 'c@d.com'],
    cc: ['e@f.com'],
    subject: '主题',
    html: '<p>x</p>',
  })
  const captured = called as unknown as Record<string, unknown>
  assert.equal(captured.to, 'a@b.com,c@d.com')
  assert.equal(captured.cc, 'e@f.com')
  assert.equal(captured.from, 'GitLab <sender@example.com>')
  assert.equal(captured.subject, '主题')
  assert.equal(captured.html, '<p>x</p>')
})

test('cc 为空数组时不包含 cc 字段', async () => {
  let called: Record<string, unknown> | null = null
  const m = createMailer(cfg, {
    sendMail: async (opts) => {
      called = opts as Record<string, unknown>
    },
  })
  await m.sendMail({ to: ['a@b.com'], subject: 's', html: 'h' })
  assert.equal('cc' in (called as unknown as Record<string, unknown>), false)
})
