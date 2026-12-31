import { Docs } from '@/components/site/docs'
import { SiteFooter } from '@/components/site/site-footer'
import { SiteNav } from '@/components/site/site-nav'

export const metadata = {
  title: 'easywork · Docs tutorial',
  description:
    'Full easywork-mcp setup guide: install, four host registrations, platform login, 44 atomic tools overview, scene orchestration, e2e evidence upload, env reference.',
}

export default function DocsEnPage() {
  return (
    <>
      <SiteNav lang="en" current="docs" />
      <main className="pt-13">
        <header className="border-b">
          <div className="page-wrap pb-5 pt-12">
            <h1 className="mb-2.5 text-[30px] font-bold tracking-tight">Docs tutorial</h1>
            <p className="m-0 text-[14.5px] leading-[1.7] text-muted-foreground">
              From install to a fully running loop: one required broker URL, OAuth free login,
              tokens shared globally with auto refresh.
            </p>
          </div>
        </header>
        <Docs lang="en" />
      </main>
      <SiteFooter lang="en" />
    </>
  )
}
