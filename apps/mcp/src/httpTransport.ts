/**
 * HTTP 传输入口（EASYWORK_TRANSPORT=http）：Streamable HTTP + 登录回调路由。
 *
 * - POST/GET/DELETE /mcp：MCP Streamable HTTP，每个 session 独立 McpServer + transport；
 * - GET /callback/<loginId>：各平台 OAuth 回调（remote login 的授权 code 送达通道），
 *   浏览器在内网可直接访问本服务端口，broker 无需任何改造。
 *
 * 每个 session 的工具执行都包在 runWithSessionTokens 作用域内：login 写入、packages
 * 读 token 全部走会话内存，磁盘零凭据；进程重启/会话关闭即失效，需重新 login。
 * 鉴权：当前定位为公司内网部署（与 broker 同信任域），暂未启用请求级认证。
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { randomUUID } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { runWithSessionTokens } from '@easywork/shared'
import { createMcpServer } from './server'

const MAX_BODY_BYTES = 10 * 1024 * 1024
const LOGIN_TIMEOUT_MS = 5 * 60_000

interface SessionEntry {
  transport: StreamableHTTPServerTransport
  server: McpServer
}

const sessions = new Map<string, SessionEntry>()
const loginWaiters = new Map<string, (code: string) => void>()

/**
 * 进程级共享 token 池：任一 session login 后全部 session 共享（server 重启才失效）。
 * 共享池放大了「未登录者直接使用他人 token」的风险，因此 http 模式必须配合
 * EASYWORK_HTTP_TOKEN 做请求级鉴权（见 authorizeRequest）。
 */
const sharedTokens: Record<string, unknown> = {}

function expectedHttpToken(): string | undefined {
  return process.env.EASYWORK_HTTP_TOKEN
}

/** 请求级鉴权：EASYWORK_HTTP_TOKEN 已配置时，校验 header x-easywork-token 或 query ?token=。 */
function authorizeRequest(req: IncomingMessage, url: URL): boolean {
  const expected = expectedHttpToken()
  if (!expected) return true
  const header = req.headers['x-easywork-token']
  const got = (Array.isArray(header) ? header[0] : header) ?? url.searchParams.get('token')
  return typeof got === 'string' && got === expected
}

/** 是否以 HTTP 传输启动（缺省 stdio）。 */
export function isHttpMode(): boolean {
  return process.env.EASYWORK_TRANSPORT === 'http'
}

function httpPort(): number {
  return Number(process.env.EASYWORK_PORT ?? 3002)
}

/** 浏览器可达的本服务外部地址（OAuth redirect_uri 前缀）；内网部署时配 EASYWORK_PUBLIC_URL。 */
export function httpPublicBaseUrl(): string {
  return process.env.EASYWORK_PUBLIC_URL ?? `http://127.0.0.1:${httpPort()}`
}

/**
 * 等待指定 loginId 的 OAuth 回调 code（remote login 两步式用）。回调到达返回 code，超时抛错。
 * @param loginId login 第一步生成的会话内登录 id
 */
export function waitForLoginCode(loginId: string, timeoutMs = LOGIN_TIMEOUT_MS): Promise<string> {
  // executor 形态：engines 承诺 node>=20，Promise.withResolvers（node21+）不可用
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      loginWaiters.delete(loginId)
      reject(new Error('登录超时：5 分钟内未完成浏览器授权，请重新发起登录'))
    }, timeoutMs)
    loginWaiters.set(loginId, (code) => {
      clearTimeout(timer)
      loginWaiters.delete(loginId)
      resolve(code)
    })
  })
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('request body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function isInitializeBody(raw: string): boolean {
  try {
    const parsed: unknown = JSON.parse(raw)
    return (
      typeof parsed === 'object' &&
      parsed !== null &&
      'method' in parsed &&
      parsed.method === 'initialize'
    )
  } catch {
    return false
  }
}

async function handleMcp(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const sidHeader = req.headers['mcp-session-id']
  const sid = Array.isArray(sidHeader) ? sidHeader[0] : sidHeader
  const raw = req.method === 'POST' ? await readBody(req) : ''

  if (typeof sid === 'string' && sessions.has(sid)) {
    const entry = sessions.get(sid)!
    const parsedBody = raw ? JSON.parse(raw) : undefined
    await runWithSessionTokens(sharedTokens, () =>
      entry.transport.handleRequest(req, res, parsedBody),
    )
    return
  }

  if (req.method === 'POST' && isInitializeBody(raw)) {
    const sessionId = randomUUID()
    const entry: SessionEntry = {
      transport: new StreamableHTTPServerTransport({ sessionIdGenerator: () => sessionId }),
      server: createMcpServer(),
    }
    entry.transport.onclose = () => sessions.delete(sessionId)
    sessions.set(sessionId, entry)
    await runWithSessionTokens(sharedTokens, async () => {
      await entry.server.connect(entry.transport)
      await entry.transport.handleRequest(req, res, JSON.parse(raw))
    })
    return
  }

  res.writeHead(400, { 'Content-Type': 'application/json' })
  res.end(
    JSON.stringify({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Bad Request: no valid session' },
      id: null,
    }),
  )
}

function handleLoginCallback(res: ServerResponse, url: URL): void {
  const loginId = decodeURIComponent(url.pathname.slice('/callback/'.length))
  const code = url.searchParams.get('code')
  const waiter = loginWaiters.get(loginId)
  if (!waiter || !code) {
    res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end('<html><body><h1>无效或过期的登录回调，请重新发起登录</h1></body></html>')
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  res.end('<html><body><h1>登录成功，可关闭此页面</h1></body></html>')
  waiter(code)
}

/** 启动 HTTP server（阻塞至进程退出；由入口在 http 模式下调用）。 */
export async function startHttpServer(): Promise<void> {
  const httpServer = createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://localhost')
    if (!authorizeRequest(req, url)) {
      res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('unauthorized')
      return
    }
    if (url.pathname === '/mcp') {
      handleMcp(req, res).catch((e: unknown) => {
        console.error('[http] /mcp 处理失败：', e)
        if (!res.headersSent) res.writeHead(500)
        res.end()
      })
      return
    }
    if (url.pathname.startsWith('/callback/')) {
      handleLoginCallback(res, url)
      return
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('not found')
  })
  httpServer.listen(httpPort(), '0.0.0.0', () => {
    const auth = expectedHttpToken()
      ? '已启用 token 鉴权'
      : '⚠ 未配置 EASYWORK_HTTP_TOKEN，未启用请求级鉴权'
    console.error(`easywork-mcp http 传输已启动：http://0.0.0.0:${httpPort()}/mcp（${auth}）`)
  })
}
