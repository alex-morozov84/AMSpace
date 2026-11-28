import { z } from 'zod'

/** Account signup and organization creation are independent deployment policies. */
export const organizationsEnv = z.object({
  AMSPACE_ORGANIZATION_SLUG: z.union([z.string().min(1), z.literal('')]).optional(),
  ORG_SELF_SERVICE_CREATION_ENABLED: z.stringbool().default(true),
})
