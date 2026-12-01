-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "finance";

-- CreateEnum
CREATE TYPE "finance"."FinanceOperationKind" AS ENUM ('expense', 'income');

-- CreateTable
CREATE TABLE "finance"."operations" (
    "ownerId" TEXT NOT NULL,
    "id" UUID NOT NULL,
    "kind" "finance"."FinanceOperationKind" NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "category" TEXT,
    "needsReview" BOOLEAN NOT NULL,
    "merchant" TEXT,
    "description" TEXT,
    "note" TEXT,

    CONSTRAINT "operations_pkey" PRIMARY KEY ("ownerId","id")
);

-- CreateTable
CREATE TABLE "finance"."operation_receipts" (
    "ownerId" TEXT NOT NULL,
    "id" UUID NOT NULL,
    "requestHash" CHAR(64) NOT NULL,

    CONSTRAINT "operation_receipts_pkey" PRIMARY KEY ("ownerId","id")
);

-- CreateIndex
CREATE INDEX "operations_ownerId_occurredAt_id_idx" ON "finance"."operations"("ownerId", "occurredAt" DESC, "id" DESC);

-- AddForeignKey
ALTER TABLE "finance"."operations" ADD CONSTRAINT "operations_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "core"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."operation_receipts" ADD CONSTRAINT "operation_receipts_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "core"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
