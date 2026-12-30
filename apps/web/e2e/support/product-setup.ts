export type ProductSetupCommand = ['portal-roles', { organizationId: string; userId: string }]

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function acceptsProductSetup(target: unknown, script: string, request: unknown) {
  if (!record(target) || target.fixtureProfile !== 'amspace-t001' || !record(request)) return false
  const owner = 'amspace-owner@e2e.amcore.test'
  const accounts = [owner, 'amspace-draft@e2e.amcore.test']
  if (script === 'setup-mail-consume')
    return (
      Object.keys(request).length === 1 &&
      typeof request.to === 'string' &&
      [...accounts, 'amspace-guest@e2e.amcore.test'].includes(request.to)
    )
  const { command, input } = request
  if (script !== 'setup-command' || !record(input) || Object.keys(request).length !== 2)
    return false
  const n = Object.keys(input).length
  if (command === 'prepare-account')
    return n === 1 && typeof input.email === 'string' && accounts.includes(input.email)
  const id = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value)
  if (command === 'bootstrap')
    return n === 3 && input.name === 'AMSpace' && input.slug === 'amspace' && id(input.adminUserId)
  return command === 'portal-roles' && n === 2 && id(input.organizationId) && id(input.userId)
}
