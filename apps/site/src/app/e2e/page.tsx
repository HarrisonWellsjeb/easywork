import { SiteNav } from '@/components/site/site-nav'
import { E2eConsole } from '@/components/e2e/e2e-console'

export const metadata = {
  title: 'easywork · e2e 证据链管理台',
}

export default function E2ePage() {
  return (
    <>
      <SiteNav lang="zh" current="e2e" />
      <main>
        <E2eConsole lang="zh" />
      </main>
    </>
  )
}
