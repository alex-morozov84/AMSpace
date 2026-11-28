'use client'

import { useRef, useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import {
  createInvitationOperationId,
  inviteResponseSchema,
  type PortalApp,
  portalAppSchema,
} from '@amcore/shared'
import { z } from 'zod'

import { parseContextResponse } from '@/shared/api/context-response'
import { apiClient } from '@/shared/api/http-client'
import { useApiError } from '@/shared/api/use-api-error'
import { useRouteProgressRouter } from '@/shared/lib/route-progress/use-route-progress-router'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'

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
  const operation = useRef<{ input: string; id: string } | undefined>(undefined)
  const [submitting, setSubmitting] = useState(false)
  const [refreshing, startRefresh] = useTransition()
  const pending = submitting || refreshing
  const [message, setMessage] = useState<{ text: string; error: boolean }>()
  const [apps, setApps] = useState<PortalApp[]>(member?.apps ?? [])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const email = String(new FormData(form).get('email') ?? '')
    setSubmitting(true)
    setMessage(undefined)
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
      } else {
        const body = { email, apps }
        const input = JSON.stringify(body)
        if (operation.current?.input !== input)
          operation.current = { input, id: createInvitationOperationId() }
        headers['X-Invitation-Operation-Id'] = operation.current.id
        const result = await apiClient.post(path, body, { headers })
        parseContextResponse(binding, inviteResponseSchema, result)
        operation.current = undefined
        form.reset()
        setApps([])
      }
      setMessage({ text: t(member ? 'saved' : 'inviteRecorded'), error: false })
      startRefresh(() => router.refresh())
    } catch (error) {
      setMessage({ text: translateError(error).message, error: true })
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
      <fieldset disabled={pending} className="flex flex-wrap gap-3">
        <legend className="mb-1 text-sm font-medium">{t('applications')}</legend>
        {portalAppSchema.options.map((app) => (
          <label key={app} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={apps.includes(app)}
              onChange={(event) => {
                setApps(
                  event.target.checked ? [...apps, app] : apps.filter((value) => value !== app)
                )
              }}
            />
            {t(app)}
          </label>
        ))}
      </fieldset>
      <Button type="submit" size="sm" disabled={pending || (!member && !apps.length)}>
        {t(member ? 'saveAccess' : 'sendInvite')}
      </Button>
      {message && (
        <p role={message.error ? 'alert' : 'status'} className="text-sm">
          {message.text}
        </p>
      )}
    </form>
  )
}
