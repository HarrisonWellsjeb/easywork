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
    title: `easywork · MCP docs · ${ch.en}`,
    description:
      'Full easywork-mcp documentation: install, broker config, host registration, platform login, 44 atomic tools, scene orchestration, e2e evidence upload, env reference and FAQ.',
  }
}

export default async function EnMcpPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug } = await params
  return <McpChapterShell lang="en" slug={slug?.[0]} />
}
