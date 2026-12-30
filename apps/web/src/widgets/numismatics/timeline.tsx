import { useTranslations } from 'next-intl'
import type { CoinView } from '@amcore/shared'

import { Disclosure } from '@/shared/ui/disclosure'
import { useInstantText } from '@/shared/ui/timestamp'
export function Timeline({ coin }: { coin: CoinView }) {
  const t = useTranslations('coins'),
    fmt = useInstantText()
  const membership = (v: boolean | null) => t(v === null ? 'unknown' : v ? 'original' : 'later')
  const path = (p: { path: string[]; position: string }) =>
    [p.path.join(' / ') || t('none'), p.position].filter(Boolean).join(t('separator'))
  const events = coin.placements
    .filter((p) => !p.original)
    .map((p) => ({ at: p.since, title: t('place'), text: path(p), until: p.until, reason: '' }))
  for (const c of coin.corrections) {
    const before = membership(c.before.original),
      after = membership(c.after.original)
    const text = [
      before !== after && before + t('arrow') + after,
      path(c.before) !== path(c.after) && path(c.before) + t('arrow') + path(c.after),
    ]
      .filter(Boolean)
      .join(t('separator'))
    events.push({ at: c.at, title: t('ownerCorrection'), text, reason: c.reason, until: null })
  }
  const date = (v: string) => fmt(v, { dateStyle: 'short', timeStyle: 'short' })
  return (
    <Disclosure animated label={t('history')} className="border-t pt-2 [&>summary]:min-h-11">
      <ol>
        {events
          .sort((a, b) => b.at.localeCompare(a.at))
          .map((e, i) => (
            <li className="my-4 grid gap-1 text-sm sm:grid-cols-[9rem_1fr]" key={e.at + i}>
              <span className="text-muted-foreground">
                {date(e.at)} {e.until && t('arrow') + date(e.until)}
              </span>
              <div>
                <strong>{e.title}</strong>
                <p>{e.text}</p>
                {e.reason && (
                  <p>
                    {t('reason')} · {e.reason}
                  </p>
                )}
              </div>
            </li>
          ))}
        <li className="my-4 grid text-sm sm:grid-cols-[9rem_1fr]">
          <span className="text-muted-foreground">{date(coin.createdAt)}</span>
          <strong>{t('created')}</strong>
        </li>
      </ol>
    </Disclosure>
  )
}
