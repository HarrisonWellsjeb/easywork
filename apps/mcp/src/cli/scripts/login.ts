#!/usr/bin/env node
/**
 * login — Teambition SSO 登录，获取 userId + appToken 并写入本地。
 *
 * 流程：起本地 HTTP server(17380) → 拼 SSO URL → 打开浏览器 → 收 code → 调 broker 换 userId → 调 broker 拿 appToken → 写本地。
 */

import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import {
  readUserTokenFile,
  updateTokenSection,
  writeUserTokenFile,
  requireAppConfig,
} from '@easywork/shared'

const API_BASE = 'https://open.teambition.com/api'
const FIXED_PORT = 17380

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

/** 主流程。 */
async function main(): Promise<void> {
  // 鉴权配置（appId/orgId/brokerUrl）从 ~/.easywork/config.json 读取，值维护在公司内部文档
  const cfg = requireAppConfig()
  const brokerUrl = cfg.brokerUrl

  // 1. 起本地 server，收 SSO 回调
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
      res.end('<html><body><h1>登录成功，可关闭此页面</h1></body></html>')
      server.close()
      resolve(authCode)
    })
    server.on('error', reject)
    server.listen(FIXED_PORT, '127.0.0.1', () => {
      const redirectUri = `http://127.0.0.1:${FIXED_PORT}/callback`
      const state = Math.random().toString(36).slice(2)
      const ssoUrl = `${API_BASE}/oauth/sso?app_id=${encodeURIComponent(cfg.teambition.appId)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`
      console.error(`SSO URL: ${ssoUrl}`)
      openBrowser(ssoUrl)
      console.error('浏览器已打开，请在浏览器中完成 Teambition 登录...')
    })
  })

  // 2. 调 broker 换 userId
  console.error('收到授权码，正在获取 userId...')
  const exchangeRes = await fetch(`${brokerUrl}/auth/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  })
  if (!exchangeRes.ok) {
    const text = await exchangeRes.text()
    throw new Error(`获取 userId 失败：${exchangeRes.status} ${exchangeRes.statusText} - ${text}`)
  }
  const { userId } = (await exchangeRes.json()) as { userId: string }

  // 3. 调 broker 拿 appToken
  console.error('正在获取 appToken...')
  const tokenRes = await fetch(`${brokerUrl}/auth/appToken`)
  if (!tokenRes.ok) {
    const text = await tokenRes.text()
    throw new Error(`获取 appToken 失败：${tokenRes.status} ${tokenRes.statusText} - ${text}`)
  }
  const { appToken, expire } = (await tokenRes.json()) as { appToken: string; expire: number }

  // 4. 合并写本地（保留 gitlab/figma/dingtalk 段；写新路径 ~/.easywork，登录一次即完成旧文件迁移）
  const existing = readUserTokenFile() ?? {}
  updateTokenSection('teambition', {
    appId: cfg.teambition.appId,
    orgId: cfg.teambition.orgId,
    userId,
    appToken,
    appTokenExpireAt: Date.now() + (expire ?? 7200) * 1000,
  })
  // 确保顶层有 brokerUrl（各包刷新 token 时依赖它）
  if (!existing.brokerUrl) {
    writeUserTokenFile({ ...readUserTokenFile(), brokerUrl } as Record<string, unknown>)
  }

  console.error(`登录成功！userId=${userId}`)
}

main().catch((err) => {
  console.error(`错误：${(err as Error).message}`)
  process.exit(1)
})
