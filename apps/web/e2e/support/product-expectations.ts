import { guardedSql } from './managed-target.mjs'
import { prepareOrganization, preparePortalOwner } from './organization-fixture'

// Approved outcomes on the ordinary E2E stand. Never copy them from runtime policy.
export const publicSignup = false
export const selfServiceCreation = false
export const colleagueCanUseAdmin = false

export function prepareStaffAccess(email: string) {
  if (!email.endsWith('@e2e.amcore.test')) throw new Error('Expected isolated test account')
  const id = guardedSql(`SELECT id FROM core.users WHERE "emailCanonical"=:'email';`, {
    email,
  }).trim()
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('Unknown test user')
  const current = guardedSql(
    `SELECT "userId" FROM core.organization_bootstrap_results WHERE key='initial-organization';`
  ).trim()
  if (current === id) return
  const org = prepareOrganization(id, 'AMSpace staff access')
  preparePortalOwner(id, org.id)
}
