import { useRef, useState, useSyncExternalStore } from 'react'

import type { useIncomeReport } from './use-income-report'

import 'client-only'

const mobileQuery = '(width < 40rem)'

function subscribeMobile(notify: () => void) {
  const media = window.matchMedia(mobileQuery)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

export function useIncomeReportDetail(state: ReturnType<typeof useIncomeReport>) {
  const mobile = useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia(mobileQuery).matches,
    () => false
  )
  const [opened, setOpened] = useState<string>()
  const opener = useRef<HTMLElement | null>(null)

  function open(month: string, from: 'chart' | 'table') {
    opener.current = document.querySelector<HTMLElement>(
      from === 'chart'
        ? `[data-income-chart-month="${month}"]`
        : `[data-income-table-month="${month}"] button`
    )
    setOpened(month)
    state.selectMonth(month)
  }

  return {
    mobile,
    opener,
    visible: Boolean(mobile && state.month && opened === state.month),
    selectFromChart: (month: string) => open(month, 'chart'),
    selectFromTable: (month: string) => open(month, 'table'),
    close: () => setOpened(undefined),
  }
}
