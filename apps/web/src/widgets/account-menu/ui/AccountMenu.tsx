'use client'

import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { LogOut, Settings, Shield, UserRound } from 'lucide-react'

import { useCurrentUser, UserAvatar } from '@/entities/user'
import { useLogout } from '@/features/auth-logout'
import type { AuthActionBase } from '@/shared/api/auth-api'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { RouteProgressLink } from '@/shared/ui/route-progress-link'
import { Skeleton } from '@/shared/ui/skeleton'

import { ProfileDialog } from './ProfileDialog'

const accountActionClass = 'min-h-12 gap-2 px-3 text-base sm:min-h-10 sm:text-sm'

/**
 * The signed-in user's menu: avatar and name (email when there is no name) as the trigger, then
 * Profile (opens the profile dialog) and Log out. It is a ready block with no knowledge of the
 * shell: the application places it, a downstream can move, restyle or replace it.
 */
export function AccountMenu({
  logoutOptions,
  requestLogout,
  logoutDisabled,
  settingsHref,
  passwordOptions,
  securityHref = '/account/security',
}: {
  requestLogout?: (proceed: () => void) => void
  logoutDisabled?: boolean
  settingsHref?: string
  securityHref?: string
  passwordOptions?: {
    actionBase: AuthActionBase
    loginHref: string
    signInAgainHref: string
    forgotPasswordHref: string
  }
  logoutOptions?: { submit(contextSession?: string): Promise<unknown>; loginHref: string }
} = {}) {
  const t = useTranslations('account')
  const tAuth = useTranslations('auth')
  const { data, isPending } = useCurrentUser()
  const logout = useLogout(logoutOptions)
  const [profileOpen, setProfileOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const user = data?.user

  // Same footprint as the loaded trigger (the name slot has one fixed width in both), so nothing
  // in the header, the language switcher included, moves when the user arrives.
  if (isPending) return <AccountMenuSkeleton />
  if (!user) return null
  const label = user.name || user.email

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={trigger}
          render={<Button variant="ghost" className="h-auto gap-2 px-2 py-1" />}
          // WCAG 2.5.3: the accessible name starts with the visible text (the user's name or email).
          aria-label={`${label}, ${t('menuLabel')}`}
        >
          <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="sm" decorative />
          <span className="hidden w-36 truncate text-left text-sm sm:inline-block">{label}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuGroup className="sm:hidden">
            <DropdownMenuLabel className="px-3 py-2 text-sm [overflow-wrap:anywhere]">
              {user.email}
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator className="sm:hidden" />
          {settingsHref ? (
            <DropdownMenuItem
              render={<RouteProgressLink href={settingsHref} />}
              nativeButton={false}
              className={accountActionClass}
            >
              <Settings className="size-4" />
              {t('settings')}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem className={accountActionClass} onClick={() => setProfileOpen(true)}>
              <UserRound className="size-4" />
              {t('profile')}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            render={<RouteProgressLink href={securityHref} />}
            nativeButton={false}
            className={accountActionClass}
          >
            <Shield className="size-4" />
            {t('securityLink')}
          </DropdownMenuItem>
          <DropdownMenuItem
            className={accountActionClass}
            onClick={() => {
              const proceed = () => logout.mutate(data?.contextSession)
              if (requestLogout) requestLogout(proceed)
              else proceed()
            }}
            disabled={logout.isPending || logoutDisabled}
          >
            <LogOut className="size-4" />
            {tAuth('logout')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {!settingsHref && (
        <ProfileDialog
          open={profileOpen}
          onOpenChange={setProfileOpen}
          finalFocus={trigger}
          {...passwordOptions}
        />
      )}
    </>
  )
}

function AccountMenuSkeleton() {
  return (
    <div aria-hidden="true" className="flex items-center gap-2 px-2 py-1">
      <Skeleton className="size-8 rounded-full" />
      <Skeleton className="hidden h-4 w-36 sm:block" />
    </div>
  )
}
