import { balanceTotal, dateLabel, momentLabel, money, type Point } from './model'

export function BalanceChart({
  points,
  active,
  locale,
  select,
}: {
  points: Point[]
  active: string
  locale: string
  select: (id: string) => void
}) {
  const values = points.map(balanceTotal)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const step = Math.max(1, Math.round((max - min) / 3))
  const bottom = min === max ? min - step : min
  const top = min === max ? max + step : max
  const ticks = [top, Math.round((top + bottom) / 2), bottom]
  const times = points.map((point) => Date.parse(point.at))
  const first = times[0]!
  const duration = times.at(-1)! - first
  const coords = points.map((point, index) => ({
    point,
    x: duration ? 2 + (96 * (times[index]! - first)) / duration : 50,
    y: 96 - (92 * (balanceTotal(point) - bottom)) / (top - bottom),
  }))
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2">
      <div className="flex flex-col justify-between py-1 text-end text-xs text-muted-foreground tabular-nums">
        {ticks.map((value, index) => (
          <span key={index}>{money(value, locale)}</span>
        ))}
      </div>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="h-40 w-full overflow-visible text-[var(--finance-accent)] sm:h-52"
      >
        {[4, 50, 96].map((y) => (
          <path
            key={y}
            d={`M0 ${y} H100`}
            stroke="var(--border)"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {coords.length > 1 && (
          <polyline
            points={coords.map(({ x, y }) => `${x},${y}`).join(' ')}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {coords.map(({ point, x, y }) => (
          <g
            key={point.id}
            role="button"
            tabIndex={0}
            aria-label={momentLabel(point.at, locale) + ', ' + money(balanceTotal(point), locale)}
            aria-pressed={point.id === active}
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
              strokeWidth={point.id === active ? 11 : 6}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className="pointer-events-none group-hover/point:stroke-11 group-focus-visible/point:stroke-11"
            />
          </g>
        ))}
      </svg>
      <div className="col-start-2 flex justify-between gap-2 text-xs text-muted-foreground">
        <span>{dateLabel(points[0]!.at.slice(0, 10), locale)}</span>
        {points.length > 1 && <span>{dateLabel(points.at(-1)!.at.slice(0, 10), locale)}</span>}
      </div>
    </div>
  )
}
