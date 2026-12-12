CREATE TABLE finance.sources (
  "ownerId" TEXT NOT NULL REFERENCES core.users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  "nameKey" TEXT NOT NULL,
  favorite BOOLEAN NOT NULL DEFAULT false,
  archived BOOLEAN NOT NULL DEFAULT false,
  contact TEXT, phone TEXT, telegram TEXT, email TEXT, note TEXT,
  PRIMARY KEY ("ownerId", id),
  UNIQUE ("ownerId", "nameKey")
);

ALTER TABLE finance.operations ADD COLUMN "sourceId" UUID,
  ADD CONSTRAINT "operations_ownerId_sourceId_fkey" FOREIGN KEY ("ownerId", "sourceId")
    REFERENCES finance.sources("ownerId", id) ON UPDATE CASCADE,
  ADD CONSTRAINT "income_source_only" CHECK ("sourceId" IS NULL OR kind = 'income');
CREATE INDEX "operations_ownerId_sourceId_idx" ON finance.operations ("ownerId", "sourceId");

ALTER TABLE finance.catalog_choices ADD COLUMN "sourceId" UUID,
  ADD CONSTRAINT "catalog_choices_ownerId_sourceId_fkey" FOREIGN KEY ("ownerId", "sourceId")
    REFERENCES finance.sources("ownerId", id) ON UPDATE CASCADE,
  ADD CONSTRAINT "global_merchant_only" CHECK ("sourceId" IS NULL OR ("group" = 'merchant' AND "categoryKey" = '')),
  ADD CONSTRAINT "catalog_choices_ownerId_sourceId_key" UNIQUE ("ownerId", "sourceId");
