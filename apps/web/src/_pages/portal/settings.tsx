'use client'

import { useId } from 'react'
import { useTranslations } from 'next-intl'
import { SERVED_LOCALES, updateProfileSchema } from '@amcore/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useCurrentUser, userKeys } from '@/entities/user'
import { ChangePasswordForm } from '@/features/auth-change-password'
import { AvatarEditor } from '@/features/avatar-edit'
import { LocaleSwitcher } from '@/features/locale-switcher'
import { authApi } from '@/shared/api'
import {
  captureQuerySession,
  isCurrentQuerySession,
  queryOwner,
  type UserEnvelope,
} from '@/shared/api/query-session'
import { useLocalizedForm } from '@/shared/hooks/use-localized-form'
import { isThemeSetting } from '@/shared/lib/theme'
import { fixedTheme } from '@/shared/lib/theme-availability'
import { useTheme } from '@/shared/store'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { RouteProgressLink } from '@/shared/ui/route-progress-link'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Skeleton } from '@/shared/ui/skeleton'
import { toast } from '@/shared/ui/toast'

import { LocaleMenu } from './locale-menu'

const nameSchema = updateProfileSchema.pick({ name: true }).required()
const sectionClass = 'grid gap-4 rounded-xl border border-border bg-card p-5 sm:p-6'
const headingClass = 'text-lg font-semibold'

function ProfileName({ name, contextSession }: { name: string; contextSession: string }) {
  const account = useTranslations('account')
  const common = useTranslations('common')
  const id = useId()
  const queryClient = useQueryClient()
  const form = useLocalizedForm(nameSchema, { defaultValues: { name } })
  const { errors, isSubmitting } = form.formState
  const draft = form.watch('name')
  const save = useMutation({
    mutationFn: (next: string) => authApi.updateMe({ name: next }, contextSession),
    onMutate: () => captureQuerySession(queryClient),
    onSuccess: (response, _input, captured) => {
      const user = response.user
      if (!user || !isCurrentQuerySession(queryClient, captured)) return
      queryClient.setQueryData<UserEnvelope>(userKeys.me(), (old) =>
        old?.user ? { ...old, user: { ...old.user, name: user.name } } : old
      )
      form.reset({ name: user.name ?? '' })
      toast.add({ type: 'success', title: account('nameSaved') })
    },
  })

  return (
    <form
      className="grid gap-2"
      onSubmit={form.handleSubmit(async ({ name: value }) => {
        const next = value.trim()
        if (next === name) return
        if (!nameSchema.safeParse({ name: next }).success) {
          form.setError('name', { message: account('nameTooShort') })
          return
        }
        await save.mutateAsync(next).catch(() => undefined)
      })}
    >
      <Label htmlFor={id}>{account('nameLabel')}</Label>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <Input
          id={id}
          autoComplete="name"
          disabled={isSubmitting}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? id + '-error' : undefined}
          className="h-11"
          {...form.register('name')}
        />
        <Button
          type="submit"
          aria-busy={isSubmitting}
          disabled={isSubmitting || draft.trim() === name}
          className="h-11"
        >
          {common('save')}
        </Button>
      </div>
      {errors.name && (
        <p id={id + '-error'} className="text-sm text-destructive">
          {errors.name.message}
        </p>
      )}
      <ApiErrorAlert error={save.error} />
    </form>
  )
}

export function PortalSettingsContent() {
  const t = useTranslations('account')
  const passwordHeading = useId()
  const { data, isPending, error, refetch } = useCurrentUser()
  const { setting, setTheme } = useTheme()
  const user = data?.user
  const owner = queryOwner(data)
  const themeOptions = [
    { value: 'system', label: t('themeSystem') },
    { value: 'light', label: t('themeLight') },
    { value: 'dark', label: t('themeDark') },
  ]

  return (
    <div className="grid max-w-xl gap-4">
      <section className={sectionClass}>
        <h2 className={headingClass}>{t('profile')}</h2>
        {isPending && <Skeleton className="h-32 w-full" />}
        {Boolean(error) && (
          <>
            <ApiErrorAlert error={error} />
            <Button variant="outline" onClick={() => void refetch()}>
              {t('retry')}
            </Button>
          </>
        )}
        {user && (
          <>
            <AvatarEditor />
            {owner && (
              <ProfileName
                key={owner.contextSession + ':' + owner.userId}
                name={user.name ?? ''}
                contextSession={owner.contextSession}
              />
            )}
            <dl className="text-sm">
              <dt className="font-medium">{t('emailLabel')}</dt>
              <dd className="break-all text-muted-foreground">{user.email}</dd>
            </dl>
          </>
        )}
      </section>
      {user && owner && (
        <section className={sectionClass} aria-labelledby={passwordHeading}>
          <h2 id={passwordHeading} className={headingClass}>
            {t(user.hasPassword ? 'changePassword' : 'createPassword')}
          </h2>
          {user.hasPassword ? (
            <ChangePasswordForm />
          ) : (
            <RouteProgressLink href="/forgot-password">{t('createPassword')}</RouteProgressLink>
          )}
        </section>
      )}
      {!fixedTheme() && (
        <section className={sectionClass}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className={headingClass}>{t('appearance')}</h2>
            <Select
              items={themeOptions}
              value={setting}
              onValueChange={(value) => {
                if (isThemeSetting(value)) setTheme(value)
              }}
            >
              <SelectTrigger aria-label={t('appearance')} className="h-11 min-w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {themeOptions.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </section>
      )}
      {SERVED_LOCALES.length > 1 && (
        <section className={sectionClass}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className={headingClass}>{t('language')}</h2>
            <LocaleSwitcher Selector={LocaleMenu} />
          </div>
        </section>
      )}
    </div>
  )
}
