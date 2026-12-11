import { useSearchParams } from 'next/navigation'

import { type FinancePanel, isFinancePanel } from './navigation'

import 'client-only'

const panelParam = 'tab'
const defaultPanel = 'operations'

export function navigateFinancePanel(panel: FinancePanel, addHistoryEntry = false) {
  const url = new URL(window.location.href)
  if (panel === (url.searchParams.get(panelParam) ?? defaultPanel)) return
  if (panel === defaultPanel) url.searchParams.delete(panelParam)
  else url.searchParams.set(panelParam, panel)
  const target = url.pathname + url.search + url.hash
  if (addHistoryEntry) window.history.pushState(null, '', target)
  else window.history.replaceState(null, '', target)
}

export function useFinancePanel() {
  const value = useSearchParams().get(panelParam)
  const panel = isFinancePanel(value) ? value : defaultPanel

  function selectPanel(value: unknown) {
    if (isFinancePanel(value)) navigateFinancePanel(value)
  }

  return [panel, selectPanel] as const
}
