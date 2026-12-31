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
      'easywork scene playbook conventions: one SKILL.md per scene (Agent Skills open standard), same-source with the repo skills/ directory at build time.',
  }
}

export default async function SkillsEnPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug } = await params
  return (
    <>
      <SiteNav lang="en" current="skills" />
      <main className="pt-13">
        <header className="border-b">
          <div className="page-wrap pb-5 pt-12">
            <h1 className="mb-2.5 text-[30px] font-bold tracking-tight">Scene Skills</h1>
            <p className="m-0 text-[14.5px] leading-[1.7] text-muted-foreground">
              One SKILL.md per scene (Agent Skills open standard), browsed as files; same-source
              with the repo skills/ directory at build time —{' '}
              <code className="rounded-md bg-muted px-1.5 py-px font-mono text-[0.86em]">guide_flow</code>{' '}
              serves and{' '}
              <code className="rounded-md bg-muted px-1.5 py-px font-mono text-[0.86em]">easywork-skills</code>{' '}
              installs exactly these files.
            </p>
          </div>
        </header>
        <Skills lang="en" slug={slug ?? []} />
      </main>
      <SiteFooter lang="en" />
    </>
  )
}
