import type { NextConfig } from 'next'

/** 管理台 API 同源代理：/console/:path* → easywork-console（默认本机 3100）。
 *  前端一律 fetch 同源 /console/api/...，跨源 CORS 由代理消除，生产无需 console 配 CORS。 */
const consoleTarget = process.env.EASYWORK_CONSOLE_URL || 'http://localhost:3100'

const nextConfig: NextConfig = {
  output: 'standalone',
  async rewrites() {
    return [
      {
        source: '/console/:path*',
        destination: `${consoleTarget}/:path*`,
      },
    ]
  },
}

export default nextConfig
