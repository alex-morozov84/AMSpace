import { Injectable } from '@nestjs/common'

import type { FinanceTrip, FinanceTripList } from '@amcore/shared'

import type { FinanceTrip as TripRow } from '../../generated/prisma/client.js'

import { FinanceSessionService } from './finance-session.service.js'

function toTrip({ id, name, start, end, note }: TripRow): FinanceTrip {
  return {
    id,
    name,
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
    note,
  }
}

@Injectable()
export class FinanceTripsService {
  constructor(private readonly session: FinanceSessionService) {}

  list(ownerId: string): Promise<FinanceTripList> {
    return this.session.forOwner(ownerId, async (db) => {
      const trips = await db.financeTrip.findMany({
        where: { ownerId },
        orderBy: [{ start: 'desc' }, { id: 'asc' }],
      })
      const totals = await db.financeOperation.groupBy({
        by: ['tripId'],
        where: { ownerId, tripId: { not: null }, kind: 'expense' },
        _sum: { amountMinor: true },
      })
      const byTrip = new Map(
        totals.map(({ tripId, _sum }) => [tripId, String(_sum.amountMinor ?? 0n)])
      )
      return {
        items: trips.map((trip) => ({ ...toTrip(trip), expenseMinor: byTrip.get(trip.id) ?? '0' })),
      }
    })
  }

  save(ownerId: string, { id, start, end, ...fields }: FinanceTrip): Promise<FinanceTrip> {
    const data = { ...fields, start: new Date(start), end: new Date(end) }
    return this.session.forOwner(ownerId, async (db) =>
      toTrip(
        await db.financeTrip.upsert({
          where: { ownerId_id: { ownerId, id } },
          create: { ownerId, id, ...data },
          update: data,
        })
      )
    )
  }
}
