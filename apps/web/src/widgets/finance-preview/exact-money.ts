const zero = BigInt(0)
const kopecksPerRuble = BigInt(100)

export function exactMoney(value: bigint, locale: string) {
  const cents = Number((value < zero ? -value : value) % kopecksPerRuble)
  const whole = value / kopecksPerRuble
  const amount = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'RUB',
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  })
  const fraction = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false })
  return amount
    .formatToParts(value < zero && whole === zero ? -0 : whole)
    .map((part) => (part.type === 'fraction' ? fraction.format(cents) : part.value))
    .join('')
}
