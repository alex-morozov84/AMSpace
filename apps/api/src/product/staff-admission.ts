import type { StaffAdmission } from '../core/auth/staff-admission.js'
import {
  portalRoleId,
  readPortalOrganizationId,
  readPortalRoleIds,
} from '../core/organizations/portal-access.service.js'

export const productStaffAdmission: StaffAdmission = {
  mode: 'restricted',
  async check(db, userId) {
    const orgId = await readPortalOrganizationId(db)
    if (!orgId) return false
    const roles = await readPortalRoleIds(db, orgId, userId)
    return roles.includes(portalRoleId(orgId, 'owner'))
  },
}
