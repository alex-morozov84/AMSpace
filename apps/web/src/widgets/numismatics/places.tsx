import { useState } from 'react'
import { Controller } from 'react-hook-form'
import { useTranslations } from 'next-intl'
import { z } from 'zod'

import { useLocalizedForm } from '@/shared/hooks/use-localized-form'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Skeleton } from '@/shared/ui/skeleton'

import { type Place, PlaceChoice, placePath } from './controls'
import type { Props } from './gallery'
import { Busy } from './loading'
import { Leave, Modal, Problem } from './modal'
import { Cover, Photos } from './photos'
import { useGallery } from './use-gallery'
function PlaceCoins({ api, place, go }: Pick<Props, 'api' | 'go'> & { place: Place }) {
  const t = useTranslations('coins')
  const { list, marker, query } = useGallery(api.owner, {
    search: '',
    place: place.id,
    order: 'recent',
    view: 'current',
  })
  return (
    <>
      {list.map((c) => (
        <Button
          key={c.id}
          className="h-auto w-full justify-start whitespace-normal"
          variant="outline"
          onClick={() => go({ type: 'coin', id: c.id })}
        >
          {c.cover && (
            <span className="grid w-14 shrink-0">
              <Cover file={c.cover} owner={api.owner} />
            </span>
          )}
          {t('number', { n: c.number })} {c.denomination} {c.title}
        </Button>
      ))}
      <div ref={marker}>
        {query.isFetching && (
          <Busy>
            <div className="flex flex-wrap gap-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-10 w-32" />
              ))}
            </div>
          </Busy>
        )}
        {query.isPaused && <p role="status">{t('offline')}</p>}
        <Problem error={query.error} />
        {query.isError && (
          <Button
            onClick={() => (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}
          >
            {t('retry')}
          </Button>
        )}
      </div>
    </>
  )
}

const label = z.string().trim().min(1).max(120)
const schema = z.strictObject({ name: label, kind: label, parentId: z.uuid().nullable() })
type PlaceProps = Props & { place?: Place }
function PlaceForm({ api, data, go, place, close }: PlaceProps & { close: () => void }) {
  const t = useTranslations('coins')
  const [confirm, ask] = useState(false)
  const [id] = useState(() => place?.id ?? crypto.randomUUID())
  const form = useLocalizedForm<z.infer<typeof schema>>(schema, {
    defaultValues: {
      name: place?.name ?? '',
      kind: place?.kind ?? t('tray'),
      parentId: place?.parentId ?? null,
    },
  })
  const { isDirty, errors } = form.formState
  const exit = () => {
    if (!api.busy) {
      if (isDirty) ask(true)
      else close()
    }
  }
  const parents = data.places.filter((p) => {
    let current: Place | undefined = p
    while (current) {
      if (current.id === id) return false
      const parent: string | null = current.parentId
      current = data.places.find((a) => a.id === parent)
    }
    return true
  })
  return (
    <Modal heading={t(place ? 'edit' : 'newPlace')} close={exit}>
      <form
        className="grid gap-4"
        onSubmit={form.handleSubmit(async (values) => {
          if (await api.change({ action: 'place', id, ...values })) {
            close()
            go({ type: 'place', id })
          }
        })}
      >
        {(['name', 'kind'] as const).map((k) => (
          <label key={k}>
            {t(k)}
            <Input {...form.register(k)} maxLength={120} />
            {errors[k] && <span role="alert">{errors[k].message}</span>}
          </label>
        ))}
        <span>{t('parent')}</span>
        <Controller
          name="parentId"
          control={form.control}
          render={({ field }) => (
            <PlaceChoice places={parents} value={field.value} change={field.onChange} />
          )}
        />
        <Problem error={api.error} />
        <div className="flex justify-between">
          <Button type="button" variant="ghost" onClick={exit}>
            {t('cancel')}
          </Button>
          <Button type="submit" disabled={api.busy}>
            {t('save')}
          </Button>
        </div>
      </form>
      <Leave open={confirm} hide={() => ask(false)} leave={close} />
    </Modal>
  )
}
export function Places(props: PlaceProps) {
  const { data, go, place, api, start } = props
  const t = useTranslations('coins')
  const [edit, set] = useState(false)
  const back = () => go({ type: place ? 'places' : 'gallery' })
  return (
    <Modal heading={place ? placePath(data.places, place.id) : t('places')} close={back}>
      <div className="space-y-4">
        <div className="flex justify-between">
          <Button variant="ghost" onClick={back}>
            {t(place ? 'places' : 'collection')}
          </Button>
          <Button variant="outline" onClick={() => set(true)}>
            {t(place ? 'edit' : 'newPlace')}
          </Button>
        </div>
        {place ? (
          <>
            <Photos overview owner={api.owner} files={place.photos} />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => start('place', place.id)}>
                {t('overview')}
              </Button>
              <Button onClick={() => start('new', place.id)}>{t('addHere')}</Button>
            </div>
            <PlaceCoins api={api} go={go} place={place} />
          </>
        ) : (
          data.places.map((p) => (
            <Button
              key={p.id}
              className="h-auto w-full justify-start whitespace-normal"
              variant="outline"
              onClick={() => go({ type: 'place', id: p.id })}
            >
              {placePath(data.places, p.id)}
            </Button>
          ))
        )}

        {edit && (
          <PlaceForm
            {...props}
            close={() => {
              api.clear()
              set(false)
            }}
          />
        )}
      </div>
    </Modal>
  )
}
