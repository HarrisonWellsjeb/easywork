import { SiteNav } from '@/components/site/site-nav'
import { E2eConsole } from '@/components/e2e/e2e-console'

export const metadata = {
  title: 'easywork · e2e evidence console',
}

export default function E2eEnPage() {
  return (
    <>
      <SiteNav lang="en" current="e2e" />
      <main>
        <E2eConsole lang="en" />
      </main>
    </>
  )
}
