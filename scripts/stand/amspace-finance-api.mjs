export async function financePreviewApi(page, response, origin) {
  const session = response
    ? response.ok() && (await response.request().headerValue('x-amcore-context-session'))
    : await page.evaluate(async (origin) => {
        if (globalThis.location.origin !== origin)
          throw new Error('Unexpected finance preview origin')
        const me = await fetch('/api/auth/me', { redirect: 'error' })
        return me.ok && me.headers.get('x-amcore-context-session')
      }, origin)
  if (!session) throw new Error('Sample journal session unavailable')
  return (path, method = 'GET', body, file) =>
    page.evaluate(
      async ({ origin, session, path, method, body, file }) => {
        if (globalThis.location.origin !== origin)
          throw new Error('Unexpected finance preview origin')
        let payload = body === undefined ? undefined : JSON.stringify(body)
        if (file) {
          payload = new globalThis.FormData()
          payload.append(
            'file',
            new globalThis.File([Uint8Array.from(file.bytes)], file.name, {
              type: 'application/pdf',
            })
          )
        }
        const result = await fetch('/api/finance/' + path, {
          method,
          redirect: 'error',
          headers: {
            'x-amcore-context-session': session,
            ...(body !== undefined && { 'Content-Type': 'application/json' }),
          },
          body: payload,
        })
        if (!result.ok)
          throw new Error('Finance sample ' + method + ' ' + path + ' returned ' + result.status)
        if (result.status === 204) return
        if (result.headers.get('content-type')?.includes('application/json')) return result.json()
        return Array.from(new Uint8Array(await result.arrayBuffer()))
      },
      { origin, session, path, method, body, file }
    )
}
