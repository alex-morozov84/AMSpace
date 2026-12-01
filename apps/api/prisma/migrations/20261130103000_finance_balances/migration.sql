-- CreateTable
CREATE TABLE "finance"."accounts" (
    "ownerId" TEXT NOT NULL,
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("ownerId","id")
);

-- CreateTable
CREATE TABLE "finance"."snapshots" (
    "ownerId" TEXT NOT NULL,
    "id" UUID NOT NULL,
    "capturedAt" TIMESTAMPTZ(3) NOT NULL,
    "note" TEXT,

    CONSTRAINT "snapshots_pkey" PRIMARY KEY ("ownerId","id")
);

-- CreateTable
CREATE TABLE "finance"."balances" (
    "ownerId" TEXT NOT NULL,
    "snapshotId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "amountMinor" BIGINT NOT NULL,

    CONSTRAINT "balances_pkey" PRIMARY KEY ("ownerId","snapshotId","accountId")
);

-- CreateIndex
CREATE UNIQUE INDEX "accounts_ownerId_nameKey_key" ON "finance"."accounts"("ownerId", "nameKey");

-- CreateIndex
CREATE UNIQUE INDEX "snapshots_ownerId_capturedAt_key" ON "finance"."snapshots"("ownerId", "capturedAt");

-- CreateIndex
CREATE INDEX "balances_ownerId_accountId_idx" ON "finance"."balances"("ownerId", "accountId");

-- AddForeignKey
ALTER TABLE "finance"."accounts" ADD CONSTRAINT "accounts_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "core"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."snapshots" ADD CONSTRAINT "snapshots_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "core"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."balances" ADD CONSTRAINT "balances_ownerId_snapshotId_fkey" FOREIGN KEY ("ownerId", "snapshotId") REFERENCES "finance"."snapshots"("ownerId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."balances" ADD CONSTRAINT "balances_ownerId_accountId_fkey" FOREIGN KEY ("ownerId", "accountId") REFERENCES "finance"."accounts"("ownerId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
