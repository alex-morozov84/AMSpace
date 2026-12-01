-- CreateEnum
CREATE TYPE "finance"."FinanceAttachmentState" AS ENUM ('pending', 'ready', 'deleting');

-- CreateTable
CREATE TABLE "finance"."attachments" (
    "ownerId" TEXT NOT NULL,
    "operationId" UUID NOT NULL,
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "contentHash" CHAR(64) NOT NULL,
    "storageKey" TEXT NOT NULL,
    "state" "finance"."FinanceAttachmentState" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("ownerId","operationId","id")
);

-- CreateTable
CREATE TABLE "finance"."attachment_removals" (
    "storageKey" TEXT NOT NULL,
    "removedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attachment_removals_pkey" PRIMARY KEY ("storageKey")
);

-- CreateIndex
CREATE UNIQUE INDEX "attachments_storageKey_key" ON "finance"."attachments"("storageKey");

-- CreateIndex
CREATE INDEX "attachments_state_createdAt_idx" ON "finance"."attachments"("state", "createdAt");

-- CreateIndex
CREATE INDEX "attachment_removals_removedAt_idx" ON "finance"."attachment_removals"("removedAt");

-- AddForeignKey
ALTER TABLE "finance"."attachments" ADD CONSTRAINT "attachments_ownerId_operationId_fkey" FOREIGN KEY ("ownerId", "operationId") REFERENCES "finance"."operations"("ownerId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Keep object deletion durable when an operation or its owner is deleted.
CREATE FUNCTION "finance"."queue_attachment_removal"() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  INSERT INTO "finance"."attachment_removals" ("storageKey") VALUES (OLD."storageKey")
  ON CONFLICT ("storageKey") DO NOTHING;
  RETURN OLD;
END;
$$;

CREATE TRIGGER "queue_attachment_removal"
AFTER DELETE ON "finance"."attachments"
FOR EACH ROW EXECUTE FUNCTION "finance"."queue_attachment_removal"();
