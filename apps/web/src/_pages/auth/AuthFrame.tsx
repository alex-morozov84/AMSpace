import type { ReactNode } from 'react'

import { AuthLocaleSwitcher as LocaleSwitcher } from '@/features/locale-switcher'
import { AMSpaceLogo } from '@/shared/ui/amspace-logo'

import styles from './auth-frame.module.css'

export function AuthFrame({
  children,
  showLanguage = true,
}: {
  children: ReactNode
  showLanguage?: boolean
}) {
  return (
    <main className={styles.frame}>
      <AMSpaceLogo className="h-16" />
      {children}
      {showLanguage && <LocaleSwitcher variant="menu" />}
    </main>
  )
}
