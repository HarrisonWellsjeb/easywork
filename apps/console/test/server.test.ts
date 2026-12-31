import test from 'node:test'
import assert from 'node:assert/strict'
import { basename } from 'node:path'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildServer, type DingtalkMe } from '../src/server'
import { createHubStore, attachmentDir } from '../src/store'
import { loadHubConfig, type HubConfig } from '../src/config'
import type { E2eReportDoc } from '../src/validate'

/** 独立临时数据目录 + 可调配置，构建被测 app（store 真实现，落盘隔离）。 */
const buildApp = (
  opts: { uploadToken?: string; maxAttachmentMb?: number; readAll?: boolean } = {},
  dingtalkMe?: (token: string) => Promise<DingtalkMe | null>,
) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'console-app-'))
  const config: HubConfig = {
    ...loadHubConfig({}),
    dataDir,
    uploadToken: opts.uploadToken,
    publicRead: false,
    readAll: opts.readAll ?? false,
    maxAttachmentMb: opts.maxAttachmentMb ?? 200,
  }
  const store = createHubStore(join(dataDir, 'console.db'))
  const app = buildServer(config, { store, ...(dingtalkMe ? { dingtalkMe } : {}) })
  return { app, store, dataDir }
}

const report = (runId: string): E2eReportDoc => ({
  version: 1,
  runId,
  origin: 'ad-hoc',
  title: 'ad-hoc 验证',
  runner: { kind: 'agent', name: 'claude-code' },
  engine: { type: 'agent-browser' },
  startedAt: '2026-12-28T14:30:25Z',
  finishedAt: '2026-12-28T14:32:37Z',
  durationMs: 132000,
  summary: { total: 1, passed: 1, failed: 0, broken: 0, skipped: 0 },
  results: [
    {
      caseId: 'verify-checkout-500',
      title: '验证结账 500 已修复',
      status: 'passed',
      video: { path: 'attachments/verify.webm' },
    },
  ],
})

/**
 * 拼 multipart/form-data。
 * file part 协议：Content-Disposition 的 name = attachments/ 下相对路径（服务端按它落盘），
 * filename 是来源本地名（busboy 会 basename 化，服务端忽略）。
 */
const multipart = (
  files: Array<{ path: string; data: Buffer }>,
): { body: Buffer; contentType: string } => {
  const boundary = 'console-test-boundary'
  const chunks: Buffer[] = []
  for (const f of files) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${f.path}"; filename="${basename(f.path)}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
      ),
    )
    chunks.push(f.data)
    chunks.push(Buffer.from('\r\n'))
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`))
  return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` }
}

test('GET /healthz', async () => {
  const { app, store } = buildApp()
  const res = await app.inject({ method: 'GET', url: '/healthz' })
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().status, 'ok')
  await app.close()
  store.close()
})

test('未配置 token：上报开放（内网模式）', async () => {
  const { app, store } = buildApp()
  const res = await app.inject({
    method: 'POST',
    url: '/api/e2e/runs',
    body: report('20261228-143025-aaaa'),
  })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), { runId: '20261228-143025-aaaa', created: true, results: 1 })
  await app.close()
  store.close()
})

test('token 鉴权：缺/错 401，对则入库', async () => {
  const { app, store } = buildApp({ uploadToken: 'sec1' })
  const headers = { authorization: 'Bearer sec1' }

  const no = await app.inject({
    method: 'POST',
    url: '/api/e2e/runs',
    body: report('20261228-143025-bbbb'),
  })
  assert.equal(no.statusCode, 401)

  const bad = await app.inject({
    method: 'POST',
    url: '/api/e2e/runs',
    headers: { authorization: 'Bearer wrong' },
    body: report('20261228-143025-bbbb'),
  })
  assert.equal(bad.statusCode, 401)

  const ok = await app.inject({
    method: 'POST',
    url: '/api/e2e/runs',
    headers,
    body: report('20261228-143025-bbbb'),
  })
  assert.equal(ok.statusCode, 200)
  assert.deepEqual(ok.json(), { runId: '20261228-143025-bbbb', created: true, results: 1 })
  assert.ok(store.getRun('20261228-143025-bbbb'))
  await app.close()
  store.close()
})

test('非法报告 400 带逐条 errors；非法 visibility 400', async () => {
  const { app, store } = buildApp({ uploadToken: 'sec1' })
  const headers = { authorization: 'Bearer sec1' }

  const bad = await app.inject({
    method: 'POST',
    url: '/api/e2e/runs',
    headers,
    body: { ...report('20261228-143025-cccc'), version: 2, results: 'nope' },
  })
  assert.equal(bad.statusCode, 400)
  assert.match(bad.json().errors.join('\n'), /version/)

  const badVis = await app.inject({
    method: 'POST',
    url: '/api/e2e/runs?visibility=yes',
    headers,
    body: report('20261228-143025-cccc'),
  })
  assert.equal(badVis.statusCode, 400)
  await app.close()
  store.close()
})

test('readAll：匿名读全量（含 internal）；默认模式匿名 401', async () => {
  const { app, store } = buildApp({ uploadToken: 'sec1', readAll: true })
  const headers = { authorization: 'Bearer sec1' }
  await app.inject({
    method: 'POST',
    url: '/api/e2e/runs?visibility=internal',
    headers,
    body: report('20261228-143025-dddd'),
  })

  const anon = await app.inject({ method: 'GET', url: '/api/e2e/runs' })
  assert.equal(anon.statusCode, 200)
  assert.ok(anon.json().runs.some((r: { runId: string }) => r.runId === '20261228-143025-dddd'))

  const detail = await app.inject({ method: 'GET', url: '/api/e2e/runs/20261228-143025-dddd' })
  assert.equal(detail.statusCode, 200)
  await app.close()
  store.close()

  const strict = buildApp({ uploadToken: 'sec1' })
  const denied = await strict.app.inject({ method: 'GET', url: '/api/e2e/runs' })
  assert.equal(denied.statusCode, 401)
  await strict.app.close()
  strict.store.close()
})

test('上报人身份：钉钉 token 校验入库 / 无效 403 / 不带匿名', async () => {
  const { app, store } = buildApp({ uploadToken: 'sec1' }, async (token) =>
    token === 'good'
      ? { unionId: 'u1', nick: 'Wells', avatarUrl: 'https://avatars.example/w.png' }
      : null,
  )
  const headers = { authorization: 'Bearer sec1' }
  const runId = '20261229-143025-gggg'

  const ok = await app.inject({
    method: 'POST',
    url: '/api/e2e/runs',
    headers: { ...headers, 'x-e2e-uploader-token': 'good' },
    body: report(runId),
  })
  assert.equal(ok.statusCode, 200)
  const run = store.getRun(runId)
  assert.deepEqual(run?.uploader, {
    unionId: 'u1',
    nick: 'Wells',
    avatarUrl: 'https://avatars.example/w.png',
  })

  const bad = await app.inject({
    method: 'POST',
    url: '/api/e2e/runs',
    headers: { ...headers, 'x-e2e-uploader-token': 'forged' },
    body: report('20261229-143025-hhhh'),
  })
  assert.equal(bad.statusCode, 403)
  assert.equal(store.getRun('20261229-143025-hhhh'), null)

  const anon = await app.inject({
    method: 'POST',
    url: '/api/e2e/runs',
    headers,
    body: report('20261229-143025-iiii'),
  })
  assert.equal(anon.statusCode, 200)
  assert.equal(store.getRun('20261229-143025-iiii')?.uploader, null)
  await app.close()
  store.close()
})

test('visibility=public 落库；重复上报 created=false', async () => {
  const { app, store } = buildApp({ uploadToken: 'sec1' })
  const headers = { authorization: 'Bearer sec1' }
  const runId = '20261228-143025-dddd'

  await app.inject({
    method: 'POST',
    url: '/api/e2e/runs?visibility=public',
    headers,
    body: report(runId),
  })
  assert.equal(store.getRun(runId)?.visibility, 'public')

  const again = await app.inject({
    method: 'POST',
    url: '/api/e2e/runs',
    headers,
    body: report(runId),
  })
  assert.equal(again.json().created, false)
  assert.equal(store.getRun(runId)?.visibility, 'public') // 缺省保留
  await app.close()
  store.close()
})

test('附件上传：落盘 + 账目 + 幂等覆盖', async () => {
  const { app, store, dataDir } = buildApp({ uploadToken: 'sec1' })
  const runId = '20261228-143025-eeee'
  const png = Buffer.from('png-bytes-1')

  const send = (files: Array<{ path: string; data: Buffer }>) =>
    app.inject({
      method: 'POST',
      url: `/api/e2e/runs/${runId}/attachments`,
      headers: { authorization: 'Bearer sec1', 'content-type': multipart(files).contentType },
      body: multipart(files).body,
    })

  const r1 = await send([{ path: 'attachments/a.png', data: png }])
  assert.equal(r1.statusCode, 200)
  assert.equal(r1.json().stored[0].path, 'attachments/a.png')
  assert.equal(r1.json().stored[0].size, png.length)
  assert.ok(existsSync(join(dataDir, 'attachments', runId, 'attachments', 'a.png')))

  const bigger = Buffer.alloc(10, 2)
  await send([{ path: 'attachments/a.png', data: bigger }])
  assert.equal(store.listAttachments(runId)[0]?.size, bigger.length) // 账目覆盖

  assert.equal((await send([{ path: '../evil.png', data: png }])).statusCode, 400)
  assert.equal((await send([])).statusCode, 400) // 无文件 part
  assert.equal(
    (
      await app.inject({
        method: 'POST',
        url: '/api/e2e/runs/bad..id/attachments',
        headers: { authorization: 'Bearer sec1' },
      })
    ).statusCode,
    400,
  )
  await app.close()
  store.close()
})

test('附件超过单文件上限 413', async () => {
  const { app, store } = buildApp({ uploadToken: 'sec1', maxAttachmentMb: 1 })
  const big = Buffer.alloc(1.5 * 1024 * 1024, 1)
  const res = await app.inject({
    method: 'POST',
    url: '/api/e2e/runs/20261228-143025-ffff/attachments',
    headers: {
      authorization: 'Bearer sec1',
      'content-type': multipart([{ path: 'a.bin', data: big }]).contentType,
    },
    body: multipart([{ path: 'a.bin', data: big }]).body,
  })
  assert.equal(res.statusCode, 413)
  await app.close()
  store.close()
})

test('附件目录按 dataDir 隔离（attachmentDir 约定）', () => {
  assert.ok(
    attachmentDir('/data', '20261228-143025-gggg').endsWith(
      '/data/attachments/20261228-143025-gggg',
    ),
  )
})
