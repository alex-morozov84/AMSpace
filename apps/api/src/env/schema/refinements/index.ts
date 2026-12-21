import type { EnvResolved } from './derive-defaults.js'
import { providerRules } from './provider-rules.js'
import type { RefinementCtx } from './refinement-ctx.js'
import { resourceRules } from './resource-rules.js'

export { deriveConditionalDefaults } from './derive-defaults.js'
export { injectWebhookSecrets } from './webhook-secrets.js'

// Cross-field rules that span domains (providers + resources). They run after
// `deriveConditionalDefaults`, so they see resolved values such as STORAGE_DRIVER.
export function crossFieldRules(env: EnvResolved, ctx: RefinementCtx): void {
  providerRules(env, ctx)
  resourceRules(env, ctx)
  if (env.AUTH_PUBLIC_SIGNUP_ENABLED)
    ctx.addIssue({
      code: 'custom',
      path: ['AUTH_PUBLIC_SIGNUP_ENABLED'],
      message: 'AMSpace requires invitation-only registration',
    })
  if (env.ORG_SELF_SERVICE_CREATION_ENABLED)
    ctx.addIssue({
      code: 'custom',
      path: ['ORG_SELF_SERVICE_CREATION_ENABLED'],
      message: 'AMSpace requires trusted initial organization setup',
    })
  for (const prefix of ['BROWSER_SESSION', 'PLATFORM_SESSION'] as const) {
    const idle = `${prefix}_IDLE_MINUTES` as const
    const access = `${prefix}_ACCESS_SECONDS` as const
    if (env[access] >= env[idle] * 60)
      ctx.addIssue({
        code: 'custom',
        path: [access],
        message: 'Access token lifetime must be shorter than the session idle window',
      })
    if (env[idle] > env[`${prefix}_MAX_DAYS`] * 1440)
      ctx.addIssue({
        code: 'custom',
        path: [idle],
        message: 'Session idle window must fit within the maximum lifetime',
      })
  }
}
