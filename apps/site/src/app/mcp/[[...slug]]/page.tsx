import { MCP_CHAPTERS } from '@/components/site/docs'
import { McpChapterShell } from '@/components/site/mcp-shell'

export const dynamicParams = false

export function generateStaticParams() {
  return [{ slug: [] }, ...MCP_CHAPTERS.map((c) => ({ slug: [c.slug] }))]
}

export async function generateMetadata({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug } = await params
  const idx = slug?.length ? MCP_CHAPTERS.findIndex((c) => c.slug === slug[0]) : 0
  const ch = MCP_CHAPTERS[idx < 0 ? 0 : idx]
  return {
    title: `easywork · MCP 文档 · ${ch.zh}`,
    description:
      'easywork-mcp 完整接入文档：安装、broker 配置、四宿主注册、平台登录、44 个原子工具、场景编排、e2e 证据链上报、环境变量与 FAQ。',
  }
}

export default async function McpPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug } = await params
  return <McpChapterShell lang="zh" slug={slug?.[0]} />
}
