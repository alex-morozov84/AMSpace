import { createElement } from 'react'

import { PortalAdministration } from './portal/mount'

import 'server-only'

export function renderOrganizationPanel(props: {
  organizationId: string
  expectedSession: string
}) {
  return createElement(PortalAdministration, props)
}
