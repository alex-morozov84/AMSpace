export const tabs = ['operations', 'trips', 'reports', 'balance'] as const
export const accountTabs = ['operations', 'accounts', 'trips', 'reports'] as const
export type FinancePanel = 'accounts' | (typeof tabs)[number] | 'catalogPrototype'

export function isFinancePanel(value: unknown): value is FinancePanel {
  return (
    value === 'accounts' || value === 'catalogPrototype' || tabs.some((panel) => panel === value)
  )
}
