'use client'

import type { ComponentProps } from 'react'

import type { LocaleSelector } from '@/shared/ui/locale-selector'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'

export function LocaleMenu({
  items,
  value,
  pending,
  label,
  onChange,
}: ComponentProps<typeof LocaleSelector>) {
  return (
    <Select
      items={items}
      value={value}
      disabled={pending}
      onValueChange={(next) => {
        if (next) onChange(next)
      }}
    >
      <SelectTrigger aria-label={label} className="h-11 min-w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map(({ value, label }) => (
          <SelectItem key={value} value={value}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
