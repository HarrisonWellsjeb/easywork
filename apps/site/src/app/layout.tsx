import type { Metadata, Viewport } from 'next'
import './globals.css'
import { ThemeProvider } from '@/components/site/theme-provider'

export const metadata: Metadata = {
  title: 'easywork',
  description:
    'easywork 把 Teambition / GitLab / Figma / 钉钉 / e2e 证据链封装为原子 MCP 工具，AI 编码工具自主编排研发全链路。',
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  )
}
