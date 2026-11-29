import { randomUUID } from 'node:crypto'

import { expect } from '@playwright/test'

import { guardedSql } from './managed-target.mjs'

export function prepareOrganization(userId: string, name: string) {
  const id = randomUUID()
  const created = guardedSql(
    `WITH admin AS (
       SELECT id FROM core.roles WHERE name='ADMIN' AND "organizationId" IS NULL AND "isSystem"
     ), org AS (
       INSERT INTO core.organizations(id,name,slug,"updatedAt")
       SELECT :'org', :'name', :'org', now() FROM admin RETURNING id
     ), member AS (
       INSERT INTO core.org_members(id,"userId","organizationId")
       SELECT :'member', :'user', id FROM org RETURNING id
     )
     INSERT INTO core.member_roles(id,"memberId","roleId")
     SELECT :'grant', member.id, admin.id FROM member CROSS JOIN admin;`,
    { org: id, name, user: userId, member: randomUUID(), grant: randomUUID() }
  )
  expect(created).toContain('INSERT 0 1')
  return { id, name }
}
