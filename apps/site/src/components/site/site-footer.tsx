import Link from 'next/link'

import { homeDict } from '@/lib/home-dict'
import type { Lang } from '@/lib/i18n'

/** 站点 footer：产品/资源链接列 + legal 行（营销页共用）。 */
export function SiteFooter({ lang }: { lang: Lang }) {
  const d = homeDict[lang].footer
  return (
    <footer className="border-t bg-muted py-11 text-[13px] text-muted-foreground">
      <div className="page-wrap">
        <div className="flex flex-wrap gap-16">
          {d.cols.map((col) => (
            <div key={col.h}>
              <div className="mb-2.5 text-[13px] font-semibold text-foreground">{col.h}</div>
              {col.links.map(([label, href]) =>
                href.startsWith('http') ? (
                  <a key={label} href={href} target="_blank" rel="noopener" className="block py-0.5 hover:text-foreground">
                    {label}
                  </a>
                ) : (
                  <Link key={label} href={href} className="block py-0.5 hover:text-foreground">
                    {label}
                  </Link>
                ),
              )}
            </div>
          ))}
        </div>
        <div className="mt-9 flex flex-wrap justify-between gap-3 border-t pt-4.5">
          <span>{d.legal}</span>
          <span>{d.note}</span>
        </div>
      </div>
    </footer>
  )
}
