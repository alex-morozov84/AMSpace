import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { portalAppSchema } from '@amcore/shared'
import { ArrowLeft, ArrowUpRight, Coins, Wallet } from 'lucide-react'

import { ClientMessages } from '@/i18n/client-message-boundary'
import { RouteProgressLink } from '@/shared/ui/route-progress-link'
import { AccountMenu } from '@/widgets/account-menu'
import { FinancePreview } from '@/widgets/finance-preview'

import { loadPortalAccess } from './access'

function PortalFrame({ children, header }: { children: ReactNode; header?: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b border-line-soft bg-card">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-8">
          <RouteProgressLink href="/" className="text-xl font-semibold tracking-tight">
            AMSpace
          </RouteProgressLink>
          <div className="flex items-center gap-3">
            {header}
            <ClientMessages namespaces={['account', 'auth', 'nav']}>
              <AccountMenu />
            </ClientMessages>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">{children}</main>
    </div>
  )
}

const icons = { finance: Wallet, numismatics: Coins }

export async function PortalHome() {
  const [access, t] = await Promise.all([loadPortalAccess(), getTranslations('portal')])
  return (
    <PortalFrame>
      <h1 className="mb-6 text-3xl font-semibold tracking-tight sm:text-4xl">
        {t('applications')}
      </h1>
      {access.apps.length === 0 ? (
        <p className="text-muted-foreground">{t('empty')}</p>
      ) : (
        <ul className="grid max-w-3xl grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4">
          {access.apps.map((app) => {
            const Icon = icons[app]
            return (
              <li key={app}>
                <RouteProgressLink
                  href={`/apps/${app}`}
                  prefetch={false}
                  className="group flex min-h-36 flex-col items-start justify-between gap-4 rounded-xl border border-line-soft bg-card p-4 hover:border-line-strong hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:min-h-44 sm:p-5"
                >
                  <span className="rounded-lg bg-primary p-2.5 text-primary-foreground">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="flex w-full items-center justify-between gap-1 font-semibold">
                    {t(app)}
                    <ArrowUpRight className="hidden size-4 shrink-0 sm:block" aria-hidden="true" />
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

export async function PortalApplication({ params }: { params: Promise<{ app: string }> }) {
  const [access, { app }, t] = await Promise.all([
    loadPortalAccess(),
    params,
    getTranslations('portal'),
  ])
  const parsed = portalAppSchema.safeParse(app)
  if (!parsed.success || !access.apps.includes(parsed.data)) notFound()

  return (
    <PortalFrame
      header={
        <RouteProgressLink
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> {t('applications')}
        </RouteProgressLink>
      }
    >
      {parsed.data === 'finance' && process.env.AMSPACE_FINANCE_PREVIEW === '1' ? (
        <ClientMessages namespaces={['financePreview']}>
          <FinancePreview />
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
