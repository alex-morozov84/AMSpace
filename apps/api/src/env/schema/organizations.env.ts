import { z } from 'zod'

/** Account signup and organization creation are independent deployment policies. */
export const organizationsEnv = z.object({
  AMSPACE_PORTAL_ENABLED: z.stringbool().default(false),
  ORG_SELF_SERVICE_CREATION_ENABLED: z.stringbool().default(true),
})
