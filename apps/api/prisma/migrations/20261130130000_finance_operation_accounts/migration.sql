-- AlterTable
ALTER TABLE "finance"."operations" ADD COLUMN     "accountId" UUID;

-- CreateIndex
CREATE INDEX "operations_ownerId_accountId_occurredAt_id_idx" ON "finance"."operations"("ownerId", "accountId", "occurredAt" DESC, "id" DESC);

-- AddForeignKey
ALTER TABLE "finance"."operations" ADD CONSTRAINT "operations_ownerId_accountId_fkey" FOREIGN KEY ("ownerId", "accountId") REFERENCES "finance"."accounts"("ownerId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "finance"."operations" ALTER CONSTRAINT "operations_ownerId_accountId_fkey" DEFERRABLE INITIALLY DEFERRED;
