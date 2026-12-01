#!/usr/bin/env node
/**
 * login-dingtalk — 钉钉 OAuth 登录，获取 accessToken 并写入本地。
 *
 * 流程：起本地 HTTP server(17382) → 拼钉钉 authorize URL → 打开浏览器 → 收 authCode → 调 broker 换 token → 写本地。
 */

import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'

// 写死的钉钉与 broker 配置（非机密，所有用户共享；地址变动时改此处重新发布）
const DINGTALK_APP_KEY = 'dingkgl8k6qd3axx2k8b'
const BROKER_URL = 'http://10.0.0.119:3001'
const FIXED_PORT = 17382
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

  // 1. 起本地 server，收钉钉 OAuth 回调
  const authCode = await new Promise<string>((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      if (url.pathname !== '/callback') {
        res.writeHead(404)
        res.end('not found')
        return
      }
      const code = url.searchParams.get('authCode')
      if (!code) {
        res.writeHead(400)
        res.end('missing authCode')
        return
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end('<html><body><h1>钉钉登录成功，可关闭此页面</h1></body></html>')
      server.close()
      resolve(code)
    })
    server.on('error', reject)
    server.listen(FIXED_PORT, '127.0.0.1', () => {
      const params = new URLSearchParams({
        client_id: DINGTALK_APP_KEY,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid',
        prompt: 'consent',
      })
      const authUrl = `https://login.dingtalk.com/oauth2/auth?${params.toString()}`
      console.error(`钉钉 Authorize URL: ${authUrl}`)
      openBrowser(authUrl)
      console.error('浏览器已打开，请在浏览器中完成钉钉授权...')
    })
  })

  // 2. 调 broker 换 accessToken
  console.error('收到授权码，正在换取 accessToken...')
  const res = await fetch(`${brokerUrl}/auth/dingtalk/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ authCode, redirectUri }),
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`换取钉钉 accessToken 失败：${res.status} ${res.statusText} - ${text}`)
  }
  const { accessToken, refreshToken, expiresIn } = (await res.json()) as {
    accessToken: string
    refreshToken: string
    expiresIn: number
  }

  // 3. 获取用户信息（unionId）
  let unionId = ''
  let nick = ''
  try {
    const meRes = await fetch('https://api.dingtalk.com/v1.0/contact/users/me', {
      headers: { 'x-acs-dingtalk-access-token': accessToken },
    })
    if (meRes.ok) {
      const me = (await meRes.json()) as { unionId?: string; nick?: string }
      unionId = me.unionId ?? ''
      nick = me.nick ?? ''
    }
  } catch {
    // Contact.User.Read 权限可能未开通，不影响登录
  }

  // 4. 合并写入本地（保留 teambition/gitlab/figma 段）
  const existing = readExisting()
  if (!existing.brokerUrl) {
    existing.brokerUrl = BROKER_URL
  }
  existing.dingtalk = {
    accessToken,
    refreshToken,
    expireAt: Date.now() + expiresIn * 1000,
    ...(unionId ? { unionId } : {}),
    ...(nick ? { nick } : {}),
  }
  const f = TOKEN_FILE()
  mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, JSON.stringify(existing, null, 2) + '\n', 'utf8')

  console.error(`钉钉登录成功！${nick ? `用户：${nick}` : ''}`)
}

main().catch((err) => {
  console.error(`错误：${(err as Error).message}`)
  process.exit(1)
})
