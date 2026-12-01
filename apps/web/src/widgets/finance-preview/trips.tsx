import { type ComponentProps, useId, useState } from 'react'
import { useFormState, useWatch } from 'react-hook-form'
import { useLocale, useTranslations } from 'next-intl'
import { z } from 'zod'

import { useLocalizedForm } from '@/shared/hooks/use-localized-form'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { toast } from '@/shared/ui/toast'

import { DateField } from './date-fields'
import { JournalTable } from './journal'
import { money, totals, type Trip, tripDates, tripLabel } from './model'

type Props = Omit<ComponentProps<typeof JournalTable>, 'group'> & {
  addTrip: (trip: Trip) => void | Promise<void>
  detail?: (trip: Trip) => React.ReactNode
  total?: (trip: Trip) => string
  openExpense: (trip: string) => void
  activeTrip?: string
  changeTripMode: (id: string) => void
  tripModeReady: boolean
}
const tripSchema = z.object({
  name: z.string().trim().min(1).max(80),
  start: z.iso.date(),
  end: z.iso.date(),
  note: z.string().trim(),
})

export function TripsPanel({
  rows,
  accounts,
  trips,
  edit,
  addTrip,
  detail,
  total,
  openExpense,
  activeTrip,
  changeTripMode,
  tripModeReady,
}: Props) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [selected, setSelected] = useState('')
  const [creating, setCreating] = useState(false)
  const trip = trips.find((item) => item.id === selected)
  const tripRows = rows
    .filter((row) => row.trip === selected)
    .sort((a, b) => b.at.localeCompare(a.at))
  return (
    <Card className="p-4 sm:p-6">
      {trip ? (
        <>
          <Button
            variant="outline"
            className="self-center max-sm:h-11 sm:self-start"
            onClick={() => setSelected('')}
          >
            {t('backTrips')}
          </Button>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{tripLabel(trip, locale)}</h2>
            <Button
              className="finance-preview-action max-sm:h-11 max-sm:w-full"
              onClick={() => openExpense(trip.id)}
            >
              {t('tripExpense')}
            </Button>
          </div>
          <Button
            variant="outline"
            className="w-full self-start max-sm:h-11 sm:w-auto"
            disabled={!tripModeReady}
            onClick={() => changeTripMode(activeTrip === trip.id ? '' : trip.id)}
          >
            {t(activeTrip === trip.id ? 'disableTripMode' : 'enableTripMode')}
          </Button>
          {trip.note && <p>{trip.note}</p>}
          <p>
            {t('tripTotal')} /{' '}
            <strong>{total?.(trip) ?? money(totals(tripRows).expense, locale)}</strong>
          </p>
          {detail ? (
            detail(trip)
          ) : tripRows.length ? (
            <JournalTable rows={tripRows} accounts={accounts} trips={trips} edit={edit} />
          ) : (
            <p className="text-muted-foreground">{t('tripEmpty')}</p>
          )}
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{t('trips')}</h2>
            <Button className="finance-preview-action" onClick={() => setCreating(true)}>
              {t('newTrip')}
            </Button>
          </div>
          <div className="grid gap-2">
            {[...trips]
              .sort((a, b) => b.start.localeCompare(a.start))
              .map((item) => (
                <Button
                  key={item.id}
                  variant="outline"
                  className="h-auto min-h-16 justify-between gap-3 px-4 py-3 whitespace-normal"
                  onClick={() => setSelected(item.id)}
                >
                  <span className="text-start">
                    {item.name}
                    <small className="block font-normal text-muted-foreground">
                      {tripDates(item, locale)}
                    </small>
                  </span>
                  <strong>
                    {total?.(item) ??
                      money(totals(rows.filter((row) => row.trip === item.id)).expense, locale)}
                  </strong>
                </Button>
              ))}
          </div>
        </>
      )}
      {creating && (
        <TripEditor
          close={() => setCreating(false)}
          description={detail ? t('tripDatesHint') : t('demo')}
          save={async (item) => {
            await addTrip(item)
            setSelected(item.id)
            setCreating(false)
            toast.add({ type: 'success', title: t('tripCreated') })
          }}
        />
      )}
    </Card>
  )
}

function TripEditor({
  close,
  save,
  description,
}: {
  close: () => void
  save: (trip: Trip) => void | Promise<void>
  description: string
}) {
  const t = useTranslations('financePreview')
  const nameErrorId = useId()
  const form = useLocalizedForm(tripSchema, {
    defaultValues: { name: '', start: '', end: '', note: '' },
  })
  const { errors, isSubmitting } = useFormState({ control: form.control })
  const [failure, setFailure] = useState<unknown>()
  const [id] = useState(() => crypto.randomUUID())
  const [badDates, setBadDates] = useState(false)
  const [start, end] = useWatch({ control: form.control, name: ['start', 'end'] })
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) close()
      }}
    >
      <DialogContent closeLabel={t('close')}>
        <DialogHeader>
          <DialogTitle>{t('newTrip')}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={form.handleSubmit(async (values) => {
            if (values.start > values.end) {
              setBadDates(true)
              return
            }
            setBadDates(false)
            setFailure(undefined)
            try {
              await save({ id, ...values })
            } catch (error) {
              setFailure(error)
            }
          })}
        >
          <Label className="grid gap-1.5">
            {t('name')}
            <Input
              maxLength={80}
              aria-required="true"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? nameErrorId : undefined}
              {...form.register('name')}
            />
          </Label>
          {errors.name && (
            <p id={nameErrorId} role="alert" className="text-danger">
              {t('requiredName')}
            </p>
          )}
          <DateField
            label={t('start')}
            value={start}
            change={(value) => form.setValue('start', value)}
          />
          <DateField label={t('end')} value={end} change={(value) => form.setValue('end', value)} />
          <Label className="grid gap-1.5">
            {t('note')}
            <Input maxLength={2000} {...form.register('note')} />
          </Label>
          {(errors.start || errors.end) && (
            <p role="alert" className="text-danger">
              {t('chooseDates')}
            </p>
          )}
          {badDates && (
            <p role="alert" className="text-danger">
              {t('invalidDates')}
            </p>
          )}
          {failure !== undefined && <ApiErrorAlert error={failure} />}
          <DialogFooter>
            <Button
              className="finance-preview-action max-sm:h-12"
              type="submit"
              disabled={isSubmitting}
            >
              {t('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
