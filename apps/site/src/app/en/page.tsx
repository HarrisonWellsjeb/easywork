import { Home } from '@/components/site/home'
import { SiteFooter } from '@/components/site/site-footer'
import { SiteNav } from '@/components/site/site-nav'
import { homeDict } from '@/lib/home-dict'

export const metadata = { title: homeDict.en.title, description: homeDict.en.desc }

export default function HomeEnPage() {
  return (
    <>
      <SiteNav lang="en" current="home" />
      <main>
        <Home lang="en" />
      </main>
      <SiteFooter lang="en" />
    </>
  )
}
