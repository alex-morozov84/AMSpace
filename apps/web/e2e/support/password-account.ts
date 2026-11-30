import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { join } from 'node:path'

import { type CatalogueLocale, DEFAULT_LOCALE } from '@amcore/shared'

import { activeTarget, guardedSql } from './managed-target.mjs'
import {
  resetBrowserProbeDomainBudget,
  resetMfaDomainSourceBudgets,
} from './mfa-domain-fixture.mjs'

export async function preparePasswordAccount(
  email: string,
  password: string,
  options: { name?: string; emailVerified?: boolean; locale?: CatalogueLocale } = {}
) {
  const target = activeTarget()
  if (target.purpose !== 'e2e' || !email.endsWith('@e2e.amcore.test'))
    throw new Error('Password-account fixtures require an isolated E2E stand and a test email')

  resetMfaDomainSourceBudgets(target)
  resetBrowserProbeDomainBudget(target)
  const argon = createRequire(join(target.snapshot, 'apps/api/package.json'))('argon2')
  const hash: string = await argon.hash(password)
  const id = randomUUID()
  guardedSql(
    `INSERT INTO core.users (id,email,"emailCanonical","emailVerified","passwordHash",locale,name,"updatedAt")
     VALUES (:'id',:'email',:'email',:'verified'::boolean,:'hash',:'locale',NULLIF(:'name',''),now());`,
    {
      id,
      email,
      hash,
      locale: options.locale ?? DEFAULT_LOCALE,
      name: options.name ?? '',
      verified: options.emailVerified === false ? 'false' : 'true',
    }
  )
  return id
}
