import { cn } from '@/lib/utils'

/** macOS 窗口 chrome：彩色三点 + sans 标题（品牌窗口 mock 共用，恒深色窗体由使用方给底）。 */
export function MacWindowBar({ title, className }: { title: string; className?: string }) {
  return (
    <div
      className={cn(
        'flex items-center gap-2.5 border-b border-white/10 bg-white/[0.04] px-3.5 py-2.5',
        className,
      )}
    >
      <span className="flex flex-none gap-2">
        <i className="block size-3 rounded-full bg-[#ff5f57] shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.12)]" />
        <i className="block size-3 rounded-full bg-[#febc2e] shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.12)]" />
        <i className="block size-3 rounded-full bg-[#28c840] shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.12)]" />
      </span>
      <span className="mx-auto text-[12.5px] font-semibold text-[#b0b0b5]">{title}</span>
      <span className="w-[52px] flex-none" />
    </div>
  )
}

/** 恒深色窗口容器（Apple 产品影）——营销页 issue 视图 / 终端 mock 用，主题无关。 */
export function MacWindow({
  title,
  children,
  className,
}: {
  title: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-[14px] border border-white/[0.04] bg-[#08090a] text-left shadow-[3px_5px_30px_rgba(0,0,0,0.22),0_1px_3px_rgba(0,0,0,0.12)] dark:bg-[#131316]',
        className,
      )}
    >
      <MacWindowBar title={title} />
      {children}
    </div>
  )
}
