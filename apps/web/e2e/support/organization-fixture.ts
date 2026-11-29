import { createHash, randomUUID } from 'node:crypto'

import { expect } from '@playwright/test'

import { guardedSql } from './managed-target.mjs'

export function prepareOrganization(userId: string, name: string) {
  const id = `c${randomUUID().replaceAll('-', '').slice(0, 24)}`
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

/** Select the portal owner for a scenario with a prepared organization and its ADMIN grant. */
export function preparePortalOwner(userId: string, organizationId: string): void {
  const scope = createHash('sha256').update(organizationId).digest('hex')
  const prepared = guardedSql(
    `WITH actor AS (
      SELECT m.id, m."userId", m."organizationId", g.id AS grant_id, r.id AS role_id
      FROM core.org_members m JOIN core.member_roles g ON g."memberId"=m.id
      JOIN core.roles r ON r.id=g."roleId"
      JOIN core.users u ON u.id=m."userId"
      WHERE m."userId"=:'user' AND m."organizationId"=:'org'
        AND r.name='ADMIN' AND r."organizationId" IS NULL AND r."isSystem"
        AND u."emailCanonical" LIKE '%@e2e.amcore.test'
    ), owner_role AS (
      INSERT INTO core.roles (id,name,"organizationId","isSystem")
      SELECT :'owner', 'AMSpace Owner', "organizationId", true FROM actor RETURNING id
    ), owner_grant AS (
      INSERT INTO core.member_roles (id,"memberId","roleId")
      SELECT :'owner_grant_id', actor.id, owner_role.id FROM actor CROSS JOIN owner_role
    )
    MERGE INTO core.organization_bootstrap_results AS result
    USING actor ON (result.key='initial-organization')
    WHEN MATCHED THEN UPDATE SET
      "canonicalInputHash"=:'scope', "organizationId"=actor."organizationId",
      "userId"=actor."userId", "memberId"=actor.id,
      "adminRoleId"=actor.role_id, "adminGrantId"=actor.grant_id
    WHEN NOT MATCHED THEN INSERT
      (key,"canonicalInputHash","organizationId","userId","memberId","adminRoleId","adminGrantId")
    VALUES ('initial-organization', :'scope', actor."organizationId", actor."userId",
      actor.id, actor.role_id, actor.grant_id);`,
    {
      user: userId,
      org: organizationId,
      owner: `amspace-${scope}-owner`,
      owner_grant_id: randomUUID(),
      scope,
    }
  )
  expect(prepared).toContain('MERGE 1')
}
