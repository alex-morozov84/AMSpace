import { useSearchParams } from 'next/navigation'

import { isFinancePanel } from './navigation'

import 'client-only'

const panelParam = 'tab'
const defaultPanel = 'operations'

export function useFinancePanel() {
  const value = useSearchParams().get(panelParam)
  const panel = isFinancePanel(value) ? value : defaultPanel

  function selectPanel(value: unknown) {
    if (!isFinancePanel(value) || value === panel) return
    const url = new URL(window.location.href)
    if (value === defaultPanel) url.searchParams.delete(panelParam)
    else url.searchParams.set(panelParam, value)
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
  }

  return [panel, selectPanel] as const
}
