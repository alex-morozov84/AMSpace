import { z } from 'zod'

export const portalAppSchema = z.enum(['finance', 'numismatics'])
export type PortalApp = z.infer<typeof portalAppSchema>

export const portalAccessSchema = z.object({
  owner: z.boolean(),
  administrationAllowed: z.boolean(),
  apps: z.array(portalAppSchema),
})
export type PortalAccess = z.infer<typeof portalAccessSchema>

const portalAppsSchema = z
  .array(portalAppSchema)
  .max(portalAppSchema.options.length)
  .refine((apps) => new Set(apps).size === apps.length)

export const portalInviteSchema = z.strictObject({
  email: z.email().max(254),
  apps: portalAppsSchema.min(1),
})

export const portalMemberGrantSchema = z.strictObject({
  apps: portalAppsSchema,
  expectedMemberId: z.string().min(1).max(128),
  expectedAclVersion: z.number().int().nonnegative(),
})

export const portalAdministrationSchema = z.object({
  aclVersion: z.number().int().nonnegative(),
  members: z.array(
    z.object({
      id: z.string(),
      userId: z.string(),
      email: z.email(),
      apps: portalAppsSchema,
    })
  ),
  invitations: z.array(
    z.object({
      id: z.string(),
      email: z.email(),
      state: z.enum(['pending', 'accepted', 'expired', 'revoked']),
      apps: portalAppsSchema,
    })
  ),
})
