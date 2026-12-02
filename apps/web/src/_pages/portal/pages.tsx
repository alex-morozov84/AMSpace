import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { portalAppSchema } from '@amcore/shared'
import { ArrowLeft, ArrowUpRight, Coins, Wallet } from 'lucide-react'

import { ClientMessages } from '@/i18n/client-message-boundary'
import { RouteProgressLink } from '@/shared/ui/route-progress-link'
import { FinanceEntry } from '@/widgets/finance-preview'

import { loadPortalAccess } from './access'

import styles from './portal.module.css'

function PortalFrame({
  children,
  accountMenu,
  header,
  home,
  compact,
}: {
  children: ReactNode
  accountMenu: ReactNode
  header?: ReactNode
  home?: boolean
  compact?: boolean
}) {
  return (
    <div className={home ? styles.home : 'min-h-dvh bg-background'}>
      <header className="border-b border-line-soft bg-card">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-8">
          <RouteProgressLink href="/" className="text-xl font-semibold tracking-tight">
            AMSpace
          </RouteProgressLink>
          <div className="flex items-center gap-3">
            {header}
            <ClientMessages namespaces={['account', 'auth', 'nav', 'financePreview']}>
              {accountMenu}
            </ClientMessages>
          </div>
        </div>
      </header>
      <main
        className={
          compact
            ? 'mx-auto max-w-6xl px-4 py-4 sm:px-8 sm:py-12'
            : 'mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12'
        }
      >
        {children}
      </main>
    </div>
  )
}

const icons = { finance: Wallet, numismatics: Coins }

export async function PortalHome({ accountMenu }: { accountMenu: ReactNode }) {
  const [access, t] = await Promise.all([loadPortalAccess(), getTranslations('portal')])
  return (
    <PortalFrame home accountMenu={accountMenu}>
      <h1 className="mb-8 text-3xl font-semibold tracking-tight sm:text-4xl">
        {t('applications')}
      </h1>
      {access.apps.length === 0 ? (
        <p className="text-muted-foreground">{t('empty')}</p>
      ) : (
        <ul className="grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
          {access.apps.map((app) => {
            const Icon = icons[app]
            return (
              <li key={app}>
                <RouteProgressLink
                  href={`/apps/${app}`}
                  prefetch={false}
                  className={styles.appCard}
                >
                  <span className={styles.appIcon}>
                    <Icon className="size-6" aria-hidden="true" />
                  </span>
                  <span className="flex w-full items-center justify-between gap-3 text-xl font-semibold">
                    {t(app)}
                    <span className={styles.appArrow} aria-hidden="true">
                      <ArrowUpRight className="size-5" />
                    </span>
                  </span>
                </RouteProgressLink>
              </li>
            )
          })}
        </ul>
      )}
    </PortalFrame>
  )
}

export async function PortalApplication({
  accountMenu,
  params,
}: {
  accountMenu: ReactNode
  params: Promise<{ app: string }>
}) {
  const [access, { app }, t] = await Promise.all([
    loadPortalAccess(),
    params,
    getTranslations('portal'),
  ])
  const parsed = portalAppSchema.safeParse(app)
  if (!parsed.success || !access.apps.includes(parsed.data)) notFound()

  return (
    <PortalFrame
      accountMenu={accountMenu}
      compact={parsed.data === 'finance'}
      header={
        <RouteProgressLink
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> {t('applications')}
        </RouteProgressLink>
      }
    >
      {parsed.data === 'finance' ? (
        <ClientMessages namespaces={['financePreview']}>
          <FinanceEntry preview={process.env.AMSPACE_FINANCE_PREVIEW === '1'} />
        </ClientMessages>
      ) : (
        <>
          <h1 className="text-3xl font-semibold tracking-tight">{t(parsed.data)}</h1>
          <p className="mt-3 text-muted-foreground">{t('placeholder')}</p>
        </>
      )}
    </PortalFrame>
  )
}
