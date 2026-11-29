import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { join } from 'node:path'

import { DEFAULT_LOCALE } from '@amcore/shared'

import { activeTarget, guardedSql } from './managed-target.mjs'

export async function preparePasswordAccount(email: string, password: string) {
  const target = activeTarget()
  if (target.purpose !== 'e2e' || !email.endsWith('@e2e.amcore.test'))
    throw new Error('Password-account fixtures require an isolated E2E stand and a test email')

  const argon = createRequire(join(target.snapshot, 'apps/api/package.json'))('argon2')
  const hash: string = await argon.hash(password)
  guardedSql(
    `INSERT INTO core.users (id,email,"emailCanonical","emailVerified","passwordHash",locale,"updatedAt")
     VALUES (:'id',:'email',:'email',true,:'hash',:'locale',now());`,
    { id: randomUUID(), email, hash, locale: DEFAULT_LOCALE }
  )
}
