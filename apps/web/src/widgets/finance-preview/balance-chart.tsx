import { balanceTotal, dateLabel, momentLabel, money, type Point } from './model'

export function BalanceChart({
  points,
  active,
  start,
  missing,
  locale,
  select,
}: {
  points: Point[]
  active: string
  start?: string
  missing?: Set<string>
  locale: string
  select: (id: string) => void
}) {
  const values = points.filter((p) => !missing?.has(p.id)).map(balanceTotal)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const step = Math.max(100, Math.round(Math.abs(max) * 0.01))
  const bottom = min === max ? min - step : min
  const top = min === max ? max + step : max
  const ticks = [top, Math.round((top + bottom) / 2), bottom]
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 0 })
  const labels = ticks.map((value) => compact.format(value / 100))
  const distinct = new Set(labels).size === ticks.length
  const times = points.map((point) => Date.parse(point.instant ?? point.at + ':00Z'))
  const first = times[0]!
  const duration = times.at(-1)! - first
  const coords = points.map((point, index) => ({
    point,
    x: duration ? 2 + (96 * (times[index]! - first)) / duration : 50,
    y: 96 - (92 * (balanceTotal(point) - bottom)) / (top - bottom),
  }))
  const x1 = coords.find((c) => c.point.id === start)?.x
  const x2 = coords.find((c) => c.point.id === active)?.x
  const path = coords
    .map(({ x, y, point }, index) =>
      missing?.has(point.id)
        ? ''
        : (!index || missing?.has(points[index - 1]!.id) ? 'M' : 'L') + x + ' ' + y
    )
    .join(' ')
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-1 gap-y-2 sm:gap-x-3">
      <div className="flex flex-col justify-between py-1 text-end text-xs text-muted-foreground tabular-nums">
        {ticks.map((value, index) => (
          <span key={index}>
            <span className="hidden sm:inline">{money(value, locale)}</span>
            <span className="sm:hidden">{distinct ? labels[index] : money(value, locale)}</span>
          </span>
        ))}
      </div>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="h-40 w-full overflow-visible text-[var(--primary)] sm:h-52"
      >
        {x1 !== undefined && x2 !== undefined && (
          <rect
            x={Math.min(x1, x2)}
            width={Math.abs(x2 - x1)}
            y="0"
            height="100"
            fill="currentColor"
            opacity=".06"
          />
        )}
        {[4, 50, 96].map((y) => (
          <path
            key={y}
            d={`M0 ${y} H100`}
            stroke="var(--border)"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {coords.length > 1 && (
          <path
            d={path}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {coords.map(
          ({ point, x, y }) =>
            !missing?.has(point.id) && (
              <g
                key={point.id}
                role="button"
                tabIndex={0}
                aria-label={
                  momentLabel(point.at, locale) + ', ' + money(balanceTotal(point), locale)
                }
                aria-pressed={point.id === active || point.id === start}
                className="group/point cursor-pointer outline-none"
                onClick={() => select(point.id)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault()
                  select(point.id)
                }}
              >
                <ellipse
                  cx={x}
                  cy={y}
                  rx="0.5"
                  ry="2"
                  fill="transparent"
                  stroke="transparent"
                  strokeWidth="16"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d={`M${x} ${y} h0.001`}
                  stroke="currentColor"
                  strokeWidth="18"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  className="pointer-events-none opacity-0 group-hover/point:opacity-30 group-focus-visible/point:opacity-50"
                />
                <path
                  d={`M${x} ${y} h0.001`}
                  stroke="currentColor"
                  strokeWidth={point.id === active || point.id === start ? 11 : 6}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  className="pointer-events-none group-hover/point:stroke-11 group-focus-visible/point:stroke-11"
                />
              </g>
            )
        )}
      </svg>
      <div className="col-start-2 flex justify-between gap-2 text-xs text-muted-foreground">
        <span>{dateLabel(points[0]!.at.slice(0, 10), locale)}</span>
        {points.length > 1 && <span>{dateLabel(points.at(-1)!.at.slice(0, 10), locale)}</span>}
      </div>
    </div>
  )
}
