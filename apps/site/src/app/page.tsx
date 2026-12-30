import { Home } from '@/components/site/home'
import { SiteFooter } from '@/components/site/site-footer'
import { SiteNav } from '@/components/site/site-nav'
import { homeDict } from '@/lib/home-dict'

export const metadata = { title: homeDict.zh.title, description: homeDict.zh.desc }

export default function HomePage() {
  return (
    <>
      <SiteNav lang="zh" current="home" />
      <main>
        <Home lang="zh" />
      </main>
      <SiteFooter lang="zh" />
    </>
  )
}
