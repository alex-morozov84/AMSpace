/* global self, indexedDB */
self.financeOfflineDb = (() => {
  const name = 'amspace-finance-offline'
  const stores = ['device', 'operations']

  function requestResult(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }

  function open() {
    const request = indexedDB.open(name, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('device')
      const operations = request.result.createObjectStore('operations', {
        keyPath: ['ownerId', 'id'],
      })
      operations.createIndex('byOwner', 'ownerId')
    }
    return requestResult(request)
  }

  async function transaction(mode, action) {
    const db = await open()
    try {
      const tx = db.transaction(stores, mode)
      const completion = new Promise((resolve, reject) => {
        tx.oncomplete = resolve
        tx.onabort = () => reject(tx.error ?? new Error('transaction-aborted'))
        tx.onerror = () => reject(tx.error ?? new Error('transaction-failed'))
      })
      completion.catch(() => {})
      try {
        const value = await action(tx.objectStore('device'), tx.objectStore('operations'))
        await completion
        return value
      } catch (error) {
        try {
          tx.abort()
        } catch {
          // The browser may already have rolled back the transaction.
        }
        throw error
      }
    } finally {
      db.close()
    }
  }

  async function requireDevice(device, ownerId) {
    const trusted = await requestResult(device.get('active'))
    if (!trusted || (ownerId && trusted.ownerId !== ownerId)) throw new Error('not-trusted')
    return trusted
  }

  function ownOperations(operations, ownerId) {
    return operations.index('byOwner').getAll(ownerId)
  }

  return {
    active() {
      return transaction('readonly', async (device) => {
        const trusted = await requestResult(device.get('active'))
        return Boolean(trusted)
      })
    },
    shell() {
      return transaction('readonly', async (device) => {
        const trusted = await requestResult(device.get('active'))
        return trusted?.shell
      })
    },
    trust({ ownerId, sessionTag, shell }) {
      return transaction('readwrite', async (device) => {
        if (await requestResult(device.get('revoked:' + sessionTag))) throw new Error('not-trusted')
        await requestResult(device.put({ ownerId, sessionTag, shell }, 'active'))
      })
    },
    switchOwner({ ownerId }) {
      return transaction('readwrite', async (device) => {
        const trusted = await requestResult(device.get('active'))
        if (trusted && trusted.ownerId !== ownerId) await requestResult(device.delete('active'))
      })
    },
    list({ ownerId }) {
      return transaction('readonly', async (device, operations) => {
        const trusted = await requireDevice(device, ownerId)
        return requestResult(ownOperations(operations, trusted.ownerId))
      })
    },
    enqueue({ ownerId, operation }) {
      return transaction('readwrite', async (device, operations) => {
        const trusted = await requireDevice(device, ownerId)
        await requestResult(operations.add({ ...operation, ownerId: trusted.ownerId }))
      })
    },
    replace({ ownerId, operation }) {
      return transaction('readwrite', async (device, operations) => {
        const trusted = await requireDevice(device, ownerId)
        const key = [trusted.ownerId, operation.id]
        if (!(await requestResult(operations.getKey(key)))) return
        await requestResult(operations.put({ ...operation, ownerId: trusted.ownerId }))
      })
    },
    remove({ ownerId, id }) {
      return transaction('readwrite', async (device, operations) => {
        const trusted = await requireDevice(device, ownerId)
        await requestResult(operations.delete([trusted.ownerId, id]))
      })
    },
    pending({ ownerId }) {
      return transaction('readonly', async (device, operations) => {
        const trusted = await requestResult(device.get('active'))
        if (!trusted || trusted.ownerId !== ownerId) return 0
        return requestResult(operations.index('byOwner').count(ownerId))
      })
    },
    logout({ ownerId, sessionTag, discard }) {
      return transaction('readwrite', async (device, operations) => {
        const trusted = await requestResult(device.get('active'))
        const matches = trusted?.ownerId === ownerId && trusted.sessionTag === sessionTag
        if (!matches && (discard || trusted?.ownerId === ownerId)) throw new Error('not-trusted')
        const keys = await requestResult(operations.index('byOwner').getAllKeys(ownerId))
        if (keys.length && !discard) return false
        for (const key of keys) await requestResult(operations.delete(key))
        if (matches) await requestResult(device.delete('active'))
        if (sessionTag) await requestResult(device.put(true, 'revoked:' + sessionTag))
        return true
      })
    },
  }
})()
