#!/usr/bin/env node
/**
 * login-figma — Figma OAuth 登录，获取 access_token 并写入本地。
 *
 * 流程：起本地 HTTP server(17381) → 拼 Figma authorize URL → 打开浏览器 → 收 code → 调 broker 换 token → 写本地。
 */

import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'

// 写死的 Figma 与 broker 配置（client_id 非机密，所有用户共享；地址变动时改此处重新发布）
const FIGMA_APP_ID = '9aCJEYDjcxmrxMHDAeJTr6'
const FIGMA_SCOPE = 'file_content:read'
const BROKER_URL = 'http://10.0.0.119:3001'
const FIXED_PORT = 17381
const TOKEN_FILE = (): string => join(homedir(), '.yq-workflow', 'user-token.json')

/** 平台无关打开浏览器。 */
function openBrowser(url: string): void {
  const cmd =
    process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open'
  try {
    const child = spawn(cmd, [url], { detached: true, stdio: 'ignore' })
    child.on('error', () => {
      console.error(`无法自动打开浏览器，请手动访问：\n${url}`)
    })
    child.unref()
  } catch {
    console.error(`无法自动打开浏览器，请手动访问：\n${url}`)
  }
}

/** 读取现有 user-token.json（合并写入，不覆盖其他段）。 */
function readExisting(): Record<string, unknown> {
  const f = TOKEN_FILE()
  if (!existsSync(f)) return {}
  try {
    return JSON.parse(readFileSync(f, 'utf8')) as Record<string, unknown>
  } catch {
    return {}
  }
}

/** 主流程。 */
async function main(): Promise<void> {
  const brokerUrl = BROKER_URL
  const redirectUri = `http://127.0.0.1:${FIXED_PORT}/callback`

  // 1. 起本地 server，收 Figma OAuth 回调
  const code = await new Promise<string>((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      if (url.pathname !== '/callback') {
        res.writeHead(404)
        res.end('not found')
        return
      }
      const authCode = url.searchParams.get('code')
      if (!authCode) {
        res.writeHead(400)
        res.end('missing code')
        return
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end('<html><body><h1>Figma 登录成功，可关闭此页面</h1></body></html>')
      server.close()
      resolve(authCode)
    })
    server.on('error', reject)
    server.listen(FIXED_PORT, '127.0.0.1', () => {
      const state = Math.random().toString(36).slice(2)
      const params = new URLSearchParams({
        client_id: FIGMA_APP_ID,
        redirect_uri: redirectUri,
        scope: FIGMA_SCOPE,
        state,
        response_type: 'code',
      })
      const authUrl = `https://www.figma.com/oauth?${params.toString()}`
      console.error(`Figma Authorize URL: ${authUrl}`)
      openBrowser(authUrl)
      console.error('浏览器已打开，请在浏览器中完成 Figma 授权...')
    })
  })

  // 2. 调 broker 换 access_token
  console.error('收到授权码，正在换取 access_token...')
  const res = await fetch(`${brokerUrl}/auth/figma/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, redirectUri }),
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`换取 Figma access_token 失败：${res.status} ${res.statusText} - ${text}`)
  }
  const { accessToken, refreshToken, expiresIn } = (await res.json()) as {
    accessToken: string
    refreshToken: string
    expiresIn: number
  }

  // 3. 合并写入本地（保留 teambition/gitlab 段）
  const existing = readExisting()
  // 确保顶层有 brokerUrl（刷新 token 时 config.ts 依赖它）
  if (!existing.brokerUrl) {
    existing.brokerUrl = BROKER_URL
  }
  existing.figma = {
    accessToken,
    refreshToken,
    expireAt: Date.now() + expiresIn * 1000,
  }
  const f = TOKEN_FILE()
  mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, JSON.stringify(existing, null, 2) + '\n', 'utf8')

  console.error('Figma 登录成功！')
}

main().catch((err) => {
  console.error(`错误：${(err as Error).message}`)
  process.exit(1)
})
