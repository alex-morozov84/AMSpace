import { ORGANIZATION_CONTEXT_FAMILY } from '@amcore/shared'

/** Application composition: downstream tenant modules contribute their public family here. */
export const productOrganizationFamilies = Object.freeze([ORGANIZATION_CONTEXT_FAMILY])

export const productPersonalSessionRoots = Object.freeze(['/api/v1/finance', '/api/v1/numismatics'])
