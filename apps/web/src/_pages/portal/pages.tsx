import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { portalAppSchema } from '@amcore/shared'
import { ArrowUpRight, Coins, Wallet } from 'lucide-react'

import { ClientMessages } from '@/i18n/client-message-boundary'
import { redirect } from '@/i18n/navigation'
import { requireSession } from '@/shared/api/bff/dal'
import { AMSpaceLogo } from '@/shared/ui/amspace-logo'
import { RouteProgressLink } from '@/shared/ui/route-progress-link'
import { sessionAdmission } from '@/shared/ui/session-admission.server'
import { SessionBanner } from '@/widgets/account-menu'
import { FinanceEntry, FinanceHeaderMenu } from '@/widgets/finance-preview'

import { loadPortalAccess } from './access'
import { PortalSettingsContent } from './settings'
import { StartApplicationSelect } from './start-application-select'
import { readStartApplication, saveStartApplication } from './start-preference'

import styles from './portal.module.css'

function PortalFrame({
  children,
  accountMenu,
  logoLink,
  compact,
  headerActions,
}: {
  children: ReactNode
  accountMenu: ReactNode
  logoLink?: { href: string; label: string }
  compact?: boolean
  headerActions?: ReactNode
}) {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line-soft bg-card">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            {headerActions && (
              <ClientMessages namespaces={['financePreview']}>{headerActions}</ClientMessages>
            )}
            {logoLink ? (
              <RouteProgressLink
                href={logoLink.href}
                aria-label={`AMSpace, ${logoLink.label}`}
                title={logoLink.label}
                className="inline-flex items-center"
              >
                <AMSpaceLogo decorative />
              </RouteProgressLink>
            ) : (
              <div className="inline-flex items-center">
                <AMSpaceLogo />
              </div>
            )}
          </div>
          <div className="flex items-center gap-3">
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
        <SessionBanner />
        {children}
      </main>
    </div>
  )
}

const icons = { finance: Wallet, numismatics: Coins }

export async function PortalHome({
  accountMenu,
  explicitList = false,
}: {
  accountMenu: ReactNode
  explicitList?: boolean
}) {
  const admission = await sessionAdmission(requireSession())
  if (!admission.admitted) return admission.fallback
  const { user } = admission.session
  const [access, locale, t] = await Promise.all([
    loadPortalAccess(),
    getLocale(),
    getTranslations('portal'),
  ])
  const target =
    access.apps.length === 1
      ? access.apps[0]
      : !explicitList && access.apps.length > 1
        ? await readStartApplication(user.id, access.apps)
        : 'list'
  if (target !== 'list') return redirect({ href: `/apps/${target}`, locale })

  return (
    <PortalFrame accountMenu={accountMenu}>
      <h1 className="sr-only">{t('applications')}</h1>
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
  const admission = await sessionAdmission(requireSession())
  if (!admission.admitted) return admission.fallback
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
      headerActions={parsed.data === 'finance' ? <FinanceHeaderMenu /> : undefined}
      logoLink={access.apps.length > 1 ? { href: '/apps', label: t('applicationList') } : undefined}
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

export async function PortalSettings({ accountMenu }: { accountMenu: ReactNode }) {
  const admission = await sessionAdmission(requireSession())
  if (!admission.admitted) return admission.fallback
  const { user } = admission.session
  const [access, t, portal] = await Promise.all([
    loadPortalAccess(),
    getTranslations('account'),
    getTranslations('portal'),
  ])
  const financeCatalog = await getTranslations('financePreview.catalogPrototype')
  const start =
    access.apps.length > 1 ? await readStartApplication(user.id, access.apps) : undefined
  const soleApp = access.apps.length === 1 ? access.apps[0] : undefined
  const logoLink = soleApp
    ? { href: `/apps/${soleApp}`, label: portal(soleApp) }
    : { href: '/apps', label: portal('applicationList') }
  return (
    <PortalFrame
      accountMenu={accountMenu}
      compact
      logoLink={logoLink}
      headerActions={
        access.apps.includes('finance') ? <FinanceHeaderMenu fromProfile /> : undefined
      }
    >
      <h1 className="mb-6 text-3xl font-semibold tracking-tight">{t('settings')}</h1>
      <div className="grid max-w-xl gap-4">
        <ClientMessages namespaces={['account', 'auth', 'common']}>
          <PortalSettingsContent />
        </ClientMessages>
        {access.apps.includes('finance') && (
          <section className="rounded-xl border bg-card p-5 sm:p-6">
            <RouteProgressLink
              href="/apps/finance?tab=catalogPrototype"
              className="font-medium underline-offset-4 hover:underline"
            >
              {financeCatalog('settingsLink')}
            </RouteProgressLink>
          </section>
        )}
        {start && (
          <ClientMessages namespaces={['portal']}>
            <StartApplicationSelect
              value={start}
              apps={access.apps}
              saveAction={saveStartApplication.bind(null, user.id)}
            />
          </ClientMessages>
        )}
      </div>
    </PortalFrame>
  )
}
