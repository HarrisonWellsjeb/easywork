import type { Metadata } from 'next'

import { SiteFooter } from '@/components/site/site-footer'
import { SiteNav } from '@/components/site/site-nav'
import { SKILL_FILES, Skills } from '@/components/site/skills'

export const dynamicParams = false

export function generateStaticParams() {
  return [{ slug: [] }, ...SKILL_FILES.map((f) => ({ slug: f.slug }))]
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug?: string[] }>
}): Promise<Metadata> {
  const { slug } = await params
  const path = slug?.length ? `/${slug.join('/')}` : ''
  return {
    title: `easywork · skills${path}`,
    description:
      'easywork 场景编排约定全文：每个场景一个 SKILL.md（Agent Skills 开放标准），与仓库 skills/ 目录构建期同源。',
  }
}

export default async function SkillsPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug } = await params
  return (
    <>
      <SiteNav lang="zh" current="skills" />
      <main className="pt-13">
        <header className="border-b">
          <div className="page-wrap pb-5 pt-12">
            <h1 className="mb-2.5 text-[30px] font-bold tracking-tight">场景 Skills</h1>
            <p className="m-0 text-[14.5px] leading-[1.7] text-muted-foreground">
              每个场景一个 SKILL.md（Agent Skills 开放标准），按文件浏览；全文与仓库 skills/
              目录构建期同源——<code className="rounded-md bg-muted px-1.5 py-px font-mono text-[0.86em]">guide_flow</code>{' '}
              下发、<code className="rounded-md bg-muted px-1.5 py-px font-mono text-[0.86em]">easywork-skills</code>{' '}
              安装的就是这些文件。
            </p>
          </div>
        </header>
        <Skills lang="zh" slug={slug ?? []} />
      </main>
      <SiteFooter lang="zh" />
    </>
  )
}
