// Finance periods are calendar values. UTC anchors keep month labels stable across devices.
export function calendarFormat(
  locale: string,
  options: Intl.DateTimeFormatOptions & { timeZone: 'UTC' }
) {
  // eslint-disable-next-line no-restricted-syntax -- Calendar labels and ranges have no account time zone.
  return new Intl.DateTimeFormat(locale, options)
}

// The journal stores Moscow wall time and uses it to select exact report boundaries.
const timeZone = 'Europe/Moscow'
// eslint-disable-next-line no-restricted-syntax -- Serializes the journal input, independent of display preferences.
const wallClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone,
  dateStyle: 'short',
  timeStyle: 'short',
})

export function moscowMinute(date: Date) {
  return wallClock.format(date).replace(' ', 'T')
}

export function moscowBoundaryTime(value: string, locale: string) {
  const date = new Date(value)
  const milliseconds = date.getUTCMilliseconds()
  // eslint-disable-next-line no-restricted-syntax -- Report boundaries must match the input down to milliseconds.
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'Europe/Moscow',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
    second: date.getUTCSeconds() || milliseconds ? '2-digit' : undefined,
    fractionalSecondDigits: milliseconds ? 3 : undefined,
  }).format(date)
}

// Prototype input follows the device clock.
export function currentMoment() {
  const value = new Date()
  // eslint-disable-next-line no-restricted-syntax -- Local datetime input requires a calendar day.
  return value.toLocaleDateString('sv-SE') + 'T' + value.toTimeString().slice(0, 5)
}
