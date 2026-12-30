import { getTranslations } from 'next-intl/server'

import { ClientMessages } from '@/i18n/client-message-boundary'

import { PortalAccessForm } from './form'
import { PortalFormMutation } from './form-mutation'
import { loadPortalAdministration } from './handlers'

export async function PortalAdministration({
  organizationId,
  expectedSession,
}: {
  organizationId: string
  expectedSession: string
}) {
  const result = await loadPortalAdministration(organizationId, expectedSession)
  if (!result) return null
  const t = await getTranslations('portal')
  const { binding, data } = result
  const base = `/product-admin/portal/${organizationId}`
  return (
    <section className="mb-6 space-y-5 rounded-xl border border-line-soft bg-card p-4 sm:p-6">
      <h2 className="text-xl font-semibold">{t('administration')}</h2>
      <ClientMessages namespaces={['portal']}>
        <PortalFormMutation>
          <PortalAccessForm key={binding} path={`${base}/invitations`} binding={binding} />
          {data.members.length > 0 && (
            <div className="space-y-3 border-t border-line-soft pt-4">
              <h3 className="font-semibold">{t('members')}</h3>
              {data.members.map((member) => (
                <PortalAccessForm
                  key={`${binding}:${member.id}`}
                  path={`${base}/members/${member.userId}`}
                  binding={binding}
                  member={{ ...member, aclVersion: data.aclVersion }}
                />
              ))}
            </div>
          )}
        </PortalFormMutation>
      </ClientMessages>
      {data.invitations.length > 0 && (
        <div className="space-y-3 border-t border-line-soft pt-4">
          <h3 className="font-semibold">{t('invitations')}</h3>
          <ul className="space-y-2">
            {data.invitations.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-baseline gap-x-3 text-sm">
                <span className="break-all">{invite.email}</span>
                <span className="text-muted-foreground">{t(invite.state)}</span>
                <span className="text-muted-foreground">
                  {invite.apps.map((app) => t(app)).join(', ')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
