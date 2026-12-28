'use client'

import { useTranslations } from 'next-intl'
import { Moon, Sun } from 'lucide-react'

import { fixedTheme } from '@/shared/lib/theme-availability'
import { useTheme } from '@/shared/store'
import { Button } from '@/shared/ui/button'

export function CollectionTheme() {
  const { resolvedTheme, setTheme } = useTheme()
  const t = useTranslations('coins')
  if (fixedTheme()) return null
  const dark = resolvedTheme === 'dark'
  return (
    <Button
      className="size-11"
      variant="ghost"
      aria-label={t(dark ? 'light' : 'dark')}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
    >
      {dark ? <Sun /> : <Moon />}
    </Button>
  )
}
