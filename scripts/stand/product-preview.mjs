import { amspaceProfiles } from './amspace-profiles.mjs'
import { printPreviewAddresses } from './preview-addresses.mjs'
import { operatorEmail } from './product-setup.mjs'

export const localProfile = 'amspace-t001'
async function prepare(m) {
  const { previewAmspace } = await import('./amspace-preview.mjs')
  return previewAmspace(m)
}
async function printMobile(m) {
  const { ownerEmail, ownerPassword } = await import('./amspace-preview.mjs')
  printPreviewAddresses(m)
  console.log('Owner:', ownerEmail, ownerPassword)
  if (m.consoleEnabled) console.log('Console:', operatorEmail, ownerPassword)
}
export const productProfiles = new Map(
  amspaceProfiles.map((name) => [
    name,
    {
      capture: true,
      ...(name === localProfile ? { local: prepare, e2e: 'product-admin-real-stack' } : {}),
      preview: prepare,
      previewUI: name === 'amspace-t004',
      verifyMobile: async (m) =>
        m.mobileNames && (await import('./amspace-preview.mjs')).verifyMobile(m),
      printMobile,
    },
  ])
)
export const mailCommand = {
  name: 'amspace-mail',
  async print(m, email) {
    const { printPreviewMailLink } = await import('./amspace-preview.mjs')
    return printPreviewMailLink(m, email)
  },
}
