import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { connect } from 'node:tls'

import type { ManagedTarget } from '../support/managed-target.mjs'

// Chromium fetches the service worker outside the page's TLS error handling.
// Pin only the product leaf verified against this disposable stand's own CA.
export async function financeWorkerPin(target: ManagedTarget): Promise<string> {
  const { hostname, protocol, port } = new URL(target.origins.product)
  if (
    target.fixtureProfile !== 'amspace-t001' ||
    target.purpose !== 'e2e' ||
    !target.caFile ||
    protocol !== 'https:' ||
    hostname !== target.hostnames.product ||
    !hostname.endsWith('.localhost') ||
    Number(port) !== target.ports.tls
  )
    throw new Error('Expected the managed AMSpace HTTPS fixture')

  const ca = await readFile(target.caFile)
  return new Promise((resolve, reject) => {
    const socket = connect({ host: '127.0.0.1', port: Number(port), servername: hostname, ca })
    socket.once('error', reject)
    socket.setTimeout(8000, () => socket.destroy(new Error('Product TLS handshake timed out')))
    socket.once('secureConnect', () => {
      const cert = socket.getPeerX509Certificate()
      socket.end()
      if (!cert) return reject(new Error('Missing product certificate'))
      const key = cert.publicKey.export({ type: 'spki', format: 'der' })
      resolve(createHash('sha256').update(key).digest('base64'))
    })
  })
}
