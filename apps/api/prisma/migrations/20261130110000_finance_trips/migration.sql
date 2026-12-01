-- AlterTable
ALTER TABLE "finance"."operations" ADD COLUMN     "tripId" UUID;

-- CreateTable
CREATE TABLE "finance"."trips" (
    "ownerId" TEXT NOT NULL,
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "start" DATE NOT NULL,
    "end" DATE NOT NULL,
    "note" TEXT NOT NULL,

    CONSTRAINT "trips_pkey" PRIMARY KEY ("ownerId","id")
);

-- CreateIndex
CREATE INDEX "trips_ownerId_start_id_idx" ON "finance"."trips"("ownerId", "start" DESC, "id");

-- CreateIndex
CREATE INDEX "operations_ownerId_tripId_occurredAt_id_idx" ON "finance"."operations"("ownerId", "tripId", "occurredAt" DESC, "id" DESC);

-- AddForeignKey
ALTER TABLE "finance"."operations" ADD CONSTRAINT "operations_ownerId_tripId_fkey" FOREIGN KEY ("ownerId", "tripId") REFERENCES "finance"."trips"("ownerId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."trips" ADD CONSTRAINT "trips_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "core"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Keep ownership cleanup independent of the order of the user cascades.
ALTER TABLE "finance"."operations" ALTER CONSTRAINT "operations_ownerId_tripId_fkey" DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE "finance"."trips" ADD CONSTRAINT "trips_date_order_check" CHECK ("start" <= "end");
ALTER TABLE "finance"."operations" ADD CONSTRAINT "operations_trip_expense_check" CHECK ("tripId" IS NULL OR "kind" = 'expense');
