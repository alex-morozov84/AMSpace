import 'client-only'

type Command =
  'trust' | 'switchOwner' | 'list' | 'enqueue' | 'replace' | 'remove' | 'pending' | 'logout'

export async function financeOfflineRequest<T>(
  command: Command,
  args: object,
  current?: () => boolean
): Promise<T> {
  const registration = await navigator.serviceWorker.getRegistration()
  if (current && !current()) throw new Error('finance-logout-session-changed')
  const target = registration?.active
  if (!target) throw new Error('finance-worker-unavailable')
  const channel = new MessageChannel()
  try {
    return await new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('finance-worker-timeout')), 8000)
      channel.port1.onmessage = ({
        data,
      }: MessageEvent<{ ok: boolean; value: T; code: string }>) => {
        window.clearTimeout(timer)
        if (data.ok) resolve(data.value)
        else reject(new Error(data.code))
      }
      target.postMessage({ scope: 'finance-offline', command, args }, [channel.port2])
    })
  } finally {
    channel.port1.close()
  }
}

export async function offlineSessionTag(contextSession: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(contextSession))
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
