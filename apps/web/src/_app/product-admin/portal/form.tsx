'use client'

import { useId, useRef, useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { inviteResponseSchema, type PortalApp, portalAppSchema } from '@amcore/shared'
import { z } from 'zod'

import { parseContextResponse } from '@/shared/api/context-response'
import { apiClient } from '@/shared/api/http-client'
import { useApiError } from '@/shared/api/use-api-error'
import { useRouteProgressRouter } from '@/shared/lib/route-progress/use-route-progress-router'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Input } from '@/shared/ui/input'
import { toast } from '@/shared/ui/toast'

import { invitationOperation } from './invitation-operation'

type Member = { id: string; email: string; apps: PortalApp[]; aclVersion: number }
const savedSchema = z.object({ saved: z.literal(true) })

export function PortalAccessForm({
  path,
  binding,
  member,
}: {
  path: string
  binding: string
  member?: Member
}) {
  const t = useTranslations('portal')
  const translateError = useApiError()
  const router = useRouteProgressRouter()
  const checkboxId = useId()
  const operation = useRef<Awaited<ReturnType<typeof invitationOperation>> | undefined>(undefined)
  const [submitting, setSubmitting] = useState(false)
  const [refreshing, startRefresh] = useTransition()
  const pending = submitting || refreshing
  const [errorMessage, setErrorMessage] = useState<string>()
  const [draft, setDraft] = useState<{ apps: PortalApp[]; original: string }>()
  const original = member?.apps.join(',') ?? ''
  const apps = draft?.apps ?? member?.apps ?? []
  const outdated = draft !== undefined && draft.original !== original

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || outdated) return
    const form = event.currentTarget
    const email = String(new FormData(form).get('email') ?? '')
    setSubmitting(true)
    setErrorMessage(undefined)
    try {
      const headers: Record<string, string> = { 'X-AMCore-Context-Session': binding }
      if (member) {
        const result = await apiClient.post(
          path,
          {
            apps,
            expectedMemberId: member.id,
            expectedAclVersion: member.aclVersion,
          },
          { headers }
        )
        parseContextResponse(binding, savedSchema, result)
        setDraft(undefined)
      } else {
        const body = {
          email: email.trim(),
          apps: portalAppSchema.options.filter((app) => apps.includes(app)),
        }
        const intent = await invitationOperation(binding, path, body, operation.current)
        operation.current = intent
        headers['X-Invitation-Operation-Id'] = intent.id
        const result = await apiClient.post(path, body, { headers })
        parseContextResponse(binding, inviteResponseSchema, result)
        intent.clear()
        operation.current = undefined
        form.reset()
        setDraft(undefined)
      }
      toast.add({
        type: 'success',
        title: t(member ? 'saved' : 'inviteRecorded'),
        description: member ? undefined : t('inviteNextStep'),
      })
      startRefresh(() => router.refresh())
    } catch (error) {
      setErrorMessage(translateError(error).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-line-soft p-3">
      {member ? (
        <p className="break-all font-medium">{member.email}</p>
      ) : (
        <label className="block max-w-sm space-y-1 text-sm">
          <span>{t('email')}</span>
          <Input type="email" name="email" required maxLength={254} disabled={pending} />
        </label>
      )}
      <fieldset disabled={pending || outdated} className="flex flex-wrap gap-3">
        <legend className="mb-1 text-sm font-medium">{t('applications')}</legend>
        {portalAppSchema.options.map((app) => (
          <div key={app} className="flex items-center gap-2 text-sm">
            <Checkbox
              id={`${checkboxId}-${app}`}
              aria-labelledby={`${checkboxId}-${app}-label`}
              checked={apps.includes(app)}
              disabled={pending || outdated}
              onCheckedChange={(checked) => {
                setDraft({
                  original,
                  apps: checked ? [...apps, app] : apps.filter((value) => value !== app),
                })
              }}
            />
            <label id={`${checkboxId}-${app}-label`} htmlFor={`${checkboxId}-${app}`}>
              {t(app)}
            </label>
          </div>
        ))}
      </fieldset>
      {outdated && (
        <div className="space-y-2">
          <p role="status" className="text-sm">
            {t('accessChanged')}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => setDraft(undefined)}>
            {t('reloadAccess')}
          </Button>
        </div>
      )}
      <Button type="submit" size="sm" disabled={pending || outdated || (!member && !apps.length)}>
        {t(member ? 'saveAccess' : 'sendInvite')}
      </Button>
      {errorMessage && (
        <p role="alert" className="text-sm">
          {errorMessage}
        </p>
      )}
    </form>
  )
}
