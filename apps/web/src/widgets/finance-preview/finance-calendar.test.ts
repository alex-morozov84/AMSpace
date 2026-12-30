import { expect, it } from 'vitest'

import { calendarFormat, moscowBoundaryTime, moscowMinute } from './finance-calendar'

it('separates the Moscow accounting year from the device and the UTC calendar', () => {
  const boundary = '2026-12-31T21:00:00.001Z'
  expect(moscowMinute(new Date(boundary))).toBe('2027-01-01T00:00')
  expect(moscowMinute(new Date('2026-12-31T20:59:59.999Z'))).toBe('2026-12-31T23:59')
  expect(moscowBoundaryTime(boundary, 'en')).toBe('00:00:00.001')
  expect(
    calendarFormat('en', { timeZone: 'UTC', year: 'numeric' }).format(new Date(boundary))
  ).toBe('2026')
})
