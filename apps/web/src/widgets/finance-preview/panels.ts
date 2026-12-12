export const tabs = ['operations', 'trips', 'reports', 'balance'] as const
export type FinancePanel = (typeof tabs)[number] | 'catalogPrototype'

export function isFinancePanel(value: unknown): value is FinancePanel {
  return value === 'catalogPrototype' || tabs.some((panel) => panel === value)
}
