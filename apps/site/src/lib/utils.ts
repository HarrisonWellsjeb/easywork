import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** shadcn 类名合并（条件类 + tailwind 冲突消解）。 */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))
