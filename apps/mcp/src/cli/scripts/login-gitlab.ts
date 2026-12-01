#!/usr/bin/env node
/**
 * login-gitlab — GitLab OAuth 登录，获取 access_token 并写入本地。
 *
 * 流程：起本地 HTTP server(8765) → 拼 GitLab authorize URL → 打开浏览器 → 收 code → 调 broker 换 token → 写本地。
 */

import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'

// 写死的 GitLab 与 broker 配置（非机密，所有用户共享；地址变动时改此处重新发布）
const GITLAB_API_BASE = 'http://10.0.0.110'
const GITLAB_APP_ID = '3cde4dd61a20e43f3a6692155c80a8b5b54ac298d8cf7ab341c180ed906b78eb'
const BROKER_URL = 'http://10.0.0.119:3001'
const FIXED_PORT = 8765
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

/** 读取现有 user-token.json（合并写入，不覆盖 teambition 段）。 */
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

  // 1. 起本地 server，收 GitLab OAuth 回调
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
      res.end('<html><body><h1>GitLab 登录成功，可关闭此页面</h1></body></html>')
      server.close()
      resolve(authCode)
    })
    server.on('error', reject)
    server.listen(FIXED_PORT, '127.0.0.1', () => {
      const params = new URLSearchParams({
        client_id: GITLAB_APP_ID,
        redirect_uri: redirectUri,
        response_type: 'code',
      })
      const authUrl = `${GITLAB_API_BASE}/oauth/authorize?${params.toString()}`
      console.error(`GitLab Authorize URL: ${authUrl}`)
      openBrowser(authUrl)
      console.error('浏览器已打开，请在浏览器中完成 GitLab 登录...')
    })
  })

  // 2. 调 broker 换 access_token
  console.error('收到授权码，正在换取 access_token...')
  const res = await fetch(`${brokerUrl}/auth/gitlab/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, redirectUri }),
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`换取 GitLab access_token 失败：${res.status} ${res.statusText} - ${text}`)
  }
  const { accessToken, refreshToken, expiresIn } = (await res.json()) as {
    accessToken: string
    refreshToken: string
    expiresIn: number
  }

  // 3. 合并写入本地（保留 teambition 段）
  const existing = readExisting()
  existing.gitlab = {
    accessToken,
    refreshToken,
    apiBase: GITLAB_API_BASE,
    expireAt: Date.now() + expiresIn * 1000,
  }
  const f = TOKEN_FILE()
  mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, JSON.stringify(existing, null, 2) + '\n', 'utf8')

  console.error('GitLab 登录成功！')
}

main().catch((err) => {
  console.error(`错误：${(err as Error).message}`)
  process.exit(1)
})
