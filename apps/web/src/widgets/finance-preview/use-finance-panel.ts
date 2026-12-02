import { useState } from 'react'

import { type FinancePanel, isFinancePanel } from './navigation'

import 'client-only'

const storageKey = 'amspace:finance:panel'

function readPanel(): FinancePanel {
  try {
    const saved = window.sessionStorage.getItem(storageKey)
    if (isFinancePanel(saved)) return saved
  } catch {
    // The tabs remain usable when browser storage is unavailable.
  }
  return 'operations'
}

export function useFinancePanel() {
  const [panel, setPanel] = useState(readPanel)

  function selectPanel(value: unknown) {
    if (!isFinancePanel(value)) return
    setPanel(value)
    try {
      window.sessionStorage.setItem(storageKey, value)
    } catch {
      // The selection still applies to the current page.
    }
  }

  return [panel, selectPanel] as const
}
