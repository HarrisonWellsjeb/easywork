import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { sendMailWithRetry } from '../src/service/sendMailWithRetry'
import type { Mailer, SendMailOptions } from '../src/service/mailer'

const silentLog = { info() {}, warn() {}, error() {} }

const mailer = (behavior: { failTimes: number; sent: SendMailOptions[] }): Mailer => {
  let calls = 0
  return {
    sendMail: async (opts) => {
      calls++
      if (calls <= behavior.failTimes) throw new Error('SMTP error')
      behavior.sent.push(opts)
    },
  }
}

test('首次成功：不重试', async () => {
  const cap: { sent: SendMailOptions[] } = { sent: [] }
  const m = mailer({ failTimes: 0, sent: cap.sent })
  await sendMailWithRetry(m, { to: ['a@x.com'], subject: 's', html: 'h' }, silentLog, [1, 1, 1])
  assert.equal(cap.sent.length, 1)
})

test('前2次失败、第3次成功：最终成功', async () => {
  const cap: { sent: SendMailOptions[] } = { sent: [] }
  const m = mailer({ failTimes: 2, sent: cap.sent })
  await sendMailWithRetry(m, { to: ['a@x.com'], subject: 's', html: 'h' }, silentLog, [1, 1, 1])
  assert.equal(cap.sent.length, 1)
  assert.deepEqual(cap.sent[0].to, ['a@x.com'])
})

test('3次全失败：抛最后一个错误', async () => {
  const m = mailer({ failTimes: 3, sent: [] })
  await assert.rejects(
    () => sendMailWithRetry(m, { to: ['a@x.com'], subject: 's', html: 'h' }, silentLog, [1, 1, 1]),
    /SMTP error/,
  )
})
