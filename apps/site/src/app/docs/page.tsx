import { Docs } from '@/components/site/docs'
import { SiteFooter } from '@/components/site/site-footer'
import { SiteNav } from '@/components/site/site-nav'

export const metadata = {
  title: 'easywork · 文档教程',
  description:
    'easywork-mcp 完整接入教程：安装、四宿主注册、平台登录、44 个原子工具总览、场景编排、e2e 证据链上报、环境变量参考。',
}

export default function DocsPage() {
  return (
    <>
      <SiteNav lang="zh" current="docs" />
      <main className="pt-13">
        <header className="border-b">
          <div className="page-wrap pb-5 pt-12">
            <h1 className="mb-2.5 text-[34px] font-bold tracking-tight">文档教程</h1>
            <p className="m-0 text-[15.5px] leading-[1.7] text-muted-foreground">
              从安装到全链路跑通：唯一必配一个 broker 地址，OAuth 免登，登录态全局共享自动刷新。
            </p>
          </div>
        </header>
        <Docs lang="zh" />
      </main>
      <SiteFooter lang="zh" />
    </>
  )
}
