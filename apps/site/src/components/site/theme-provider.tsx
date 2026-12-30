'use client'

import * as React from 'react'
import { ThemeProvider as NextThemesProvider } from 'next-themes'

/** 主题：跟随系统 + 手动切换持久化（localStorage 'theme'），class 策略驱动 .dark */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      enableColorScheme
      storageKey="theme"
    >
      {children}
    </NextThemesProvider>
  )
}
