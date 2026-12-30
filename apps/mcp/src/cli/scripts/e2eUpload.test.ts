import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { uploadRun, type UploadOptions } from './e2eUpload'

const opts = (over: Partial<UploadOptions> = {}): UploadOptions => ({
  baseUrl: 'http://console.test:3100/',
  token: 'sec1',
  ...over,
})

test('带 uploaderToken 时附加 x-e2e-uploader-token 头', async () => {
  const runDir = tmpRun()
  const calls: RequestInit[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (_url: string | URL, init?: RequestInit) => {
    calls.push(init ?? {})
    return new Response('{"runId":"r","created":true,"results":0}', { status: 200 })
  }) as typeof fetch
  try {
    await uploadRun(runDir, opts({ uploaderToken: 'dtok' }))
    const runHeaders = calls[0]!.headers as Record<string, string>
    assert.equal(runHeaders['x-e2e-uploader-token'], 'dtok')
    const attHeaders = calls[1]!.headers as Record<string, string>
    assert.equal(attHeaders['x-e2e-uploader-token'], undefined) // 附件请求不带
  } finally {
    globalThis.fetch = realFetch
  }
})

/** 建 tmp run 目录：report.json + attachments/（含子目录文件）。 */
const tmpRun = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'upload-run-'))
  writeFileSync(
    join(dir, 'report.json'),
    JSON.stringify({ version: 1, runId: '20261228-143025-a1b2', results: [] }),
  )
  mkdirSync(join(dir, 'attachments', 'sub'), { recursive: true })
  writeFileSync(join(dir, 'attachments', 'a.png'), 'PNGDATA')
  writeFileSync(join(dir, 'attachments', 'sub', 'b.webm'), 'WEBMDATA')
  return dir
}

test('上报 report + 逐附件：URL/header/part 形状与返回聚合', async () => {
  const runDir = tmpRun()
  const calls: Array<{ url: string; init: RequestInit }> = []
  const ackQueue = [
    { runId: '20261228-143025-a1b2', created: true, results: 2 },
    { runId: '20261228-143025-a1b2', stored: [{ path: 'attachments/a.png', size: 7 }] },
    { runId: '20261228-143025-a1b2', stored: [{ path: 'attachments/sub/b.webm', size: 8 }] },
  ]
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} })
    return new Response(JSON.stringify(ackQueue[calls.length - 1]), { status: 200 })
  }) as typeof fetch

  try {
    const r = await uploadRun(runDir, opts({ visibility: 'public' }))
    assert.equal(calls.length, 3)
    assert.equal(calls[0]!.url, 'http://console.test:3100/api/e2e/runs?visibility=public')
    assert.equal((calls[0]!.init.headers as Record<string, string>)['authorization'], 'Bearer sec1')
    assert.match(String(calls[0]!.init.body), /"runId":"20261228-143025-a1b2"/)

    assert.equal(
      calls[1]!.url,
      'http://console.test:3100/api/e2e/runs/20261228-143025-a1b2/attachments',
    )
    const part = String(calls[1]!.init.body)
    assert.match(part, /name="attachments\/a\.png"/)
    assert.match(part, /PNGDATA/)

    assert.match(String(calls[2]!.init.body), /name="attachments\/sub\/b\.webm"/)

    assert.deepEqual(r, {
      runId: '20261228-143025-a1b2',
      created: true,
      results: 2,
      stored: [
        { path: 'attachments/a.png', size: 7 },
        { path: 'attachments/sub/b.webm', size: 8 },
      ],
    })
  } finally {
    globalThis.fetch = realFetch
  }
})

test('缺 visibility 时 URL 无 query；无附件目录时只发 report', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'upload-run-'))
  writeFileSync(
    join(dir, 'report.json'),
    '{"version":1,"runId":"20261228-100000-bbbb","results":[]}',
  )
  const calls: Array<{ url: string }> = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (url: string | URL) => {
    calls.push({ url: String(url) })
    return new Response('{"runId":"20261228-100000-bbbb","created":true,"results":0}', {
      status: 200,
    })
  }) as typeof fetch
  try {
    const r = await uploadRun(dir, opts())
    assert.equal(calls.length, 1)
    assert.equal(calls[0]!.url, 'http://console.test:3100/api/e2e/runs')
    assert.deepEqual(r.stored, [])
  } finally {
    globalThis.fetch = realFetch
  }
})

test('服务端校验拒绝时带响应体报错', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'upload-run-'))
  writeFileSync(join(dir, 'report.json'), '{"version":2}')
  const realFetch = globalThis.fetch
  globalThis.fetch = (async () =>
    new Response(
      '{"error":"report.json 不满足 schema v1","errors":["version 必须是 1（schema v1）"]}',
      {
        status: 400,
      },
    )) as typeof fetch
  try {
    await assert.rejects(uploadRun(dir, opts()), /HTTP 400.*version 必须是 1/s)
  } finally {
    globalThis.fetch = realFetch
  }
})

test('缺 report.json 抛错', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'upload-run-'))
  await assert.rejects(uploadRun(dir, opts()), /未找到.*report\.json/)
})

test('附件失败带文件名中止', async () => {
  const runDir = tmpRun()
  let n = 0
  const realFetch = globalThis.fetch
  globalThis.fetch = (async () => {
    n += 1
    if (n === 1) return new Response('{"runId":"r","created":true,"results":1}', { status: 200 })
    return new Response('{"error":"too large"}', { status: 413 })
  }) as typeof fetch
  try {
    await assert.rejects(uploadRun(runDir, opts()), /attachments\/a\.png.*HTTP 413/s)
  } finally {
    globalThis.fetch = realFetch
  }
})
