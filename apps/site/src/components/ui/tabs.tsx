'use client'

import * as React from 'react'
import * as TabsPrimitive from '@radix-ui/react-tabs'
import { MotionConfig, motion } from 'motion/react'

import { cn } from '@/lib/utils'

/**
 * 受控 Tabs（value/defaultValue）经 context 向 Trigger 下发活动值，
 * 驱动 layoutId 滑动 pill（Linear 式页签）。非受控用法回退为纯文字高亮。
 */
const TabsContext = React.createContext<{ active: string | undefined; groupId: string } | null>(
  null,
)

function Tabs({
  className,
  value,
  defaultValue,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  const groupId = React.useId()
  return (
    <TabsContext.Provider value={{ active: value ?? defaultValue, groupId }}>
      <MotionConfig reducedMotion="user">
        <TabsPrimitive.Root
          data-slot="tabs"
          className={cn('flex flex-col gap-2', className)}
          value={value}
          defaultValue={defaultValue}
          {...props}
        />
      </MotionConfig>
    </TabsContext.Provider>
  )
}

function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        'inline-flex h-8 w-fit items-center justify-center gap-0.5 rounded-lg bg-muted p-[3px] text-muted-foreground',
        className,
      )}
      {...props}
    />
  )
}

function TabsTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const ctx = React.useContext(TabsContext)
  const isActive = ctx !== null && ctx.active === props.value
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        'relative inline-flex h-[calc(100%-1px)] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-transparent px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap text-muted-foreground transition-[color,box-shadow] hover:text-foreground',
        'data-[state=active]:text-foreground',
        'focus-visible:ring-[3px] focus-visible:ring-ring/50 outline-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5 [&_svg]:shrink-0',
        className,
      )}
      {...props}
    >
      {isActive && (
        <motion.span
          layoutId={`tabs-active-pill-${ctx.groupId}`}
          className="absolute inset-0 rounded-md bg-background shadow-sm"
          transition={{ type: 'spring', stiffness: 480, damping: 36, mass: 0.6 }}
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-1.5">{children}</span>
    </TabsPrimitive.Trigger>
  )
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn('flex-1 outline-none', className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
