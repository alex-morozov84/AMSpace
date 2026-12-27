import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'

import { getRetryAfterMs } from '@/shared/api/errors'
import { Button } from '@/shared/ui/button'

type Read = {
  error: unknown
  errorUpdatedAt: number
  isFetching: boolean
  refetch: () => Promise<unknown>
  isFetchNextPageError?: boolean
  fetchNextPage?: () => Promise<unknown>
}

export function Retry({ query }: { query: Read }) {
  const t = useTranslations('coins')
  const delay = getRetryAfterMs(query.error) ?? 0
  const deadline = delay > 0 ? query.errorUpdatedAt + delay : 0
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (!deadline) return
    let timer: ReturnType<typeof setTimeout>
    function tick() {
      const remaining = deadline - Date.now()
      if (remaining > 0) timer = setTimeout(tick, Math.min(remaining, 2147483647))
      else setElapsed(deadline)
    }
    timer = setTimeout(tick, 0)
    return () => clearTimeout(timer)
  }, [deadline])
  return (
    <Button
      type="button"
      disabled={query.isFetching || elapsed < deadline}
      onClick={() => {
        if (Date.now() < deadline) return
        if (query.isFetchNextPageError && query.fetchNextPage) void query.fetchNextPage()
        else void query.refetch()
      }}
    >
      {t('retry')}
    </Button>
  )
}
