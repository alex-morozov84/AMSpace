-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "numismatics";

-- CreateTable
CREATE TABLE "numismatics"."CoinArchive" (
    "singleton" INTEGER NOT NULL DEFAULT 1,
    "ownerId" TEXT NOT NULL,
    "nextNumber" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "CoinArchive_pkey" PRIMARY KEY ("singleton")
);

-- CreateTable
CREATE TABLE "numismatics"."CoinPlace" (
    "ownerId" TEXT NOT NULL,
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "parentId" UUID,

    CONSTRAINT "CoinPlace_pkey" PRIMARY KEY ("ownerId","id")
);

-- CreateTable
CREATE TABLE "numismatics"."Coin" (
    "ownerId" TEXT NOT NULL,
    "id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "version" INTEGER NOT NULL DEFAULT 1,
    "title" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "original" BOOLEAN,
    "contributor" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "condition" TEXT NOT NULL,

    CONSTRAINT "Coin_pkey" PRIMARY KEY ("ownerId","id")
);

-- CreateTable
CREATE TABLE "numismatics"."CoinPlacement" (
    "id" SERIAL NOT NULL,
    "ownerId" TEXT NOT NULL,
    "coinId" UUID NOT NULL,
    "placeId" UUID NOT NULL,
    "original" BOOLEAN NOT NULL,
    "path" TEXT[],
    "position" TEXT NOT NULL,
    "since" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "until" TIMESTAMPTZ(3),

    CONSTRAINT "CoinPlacement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "numismatics"."CoinCorrection" (
    "id" SERIAL NOT NULL,
    "ownerId" TEXT NOT NULL,
    "coinId" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoinCorrection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "numismatics"."CoinBatch" (
    "ownerId" TEXT NOT NULL,
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "placeId" UUID,
    "coinId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "command" UUID,
    "digest" TEXT,

    CONSTRAINT "CoinBatch_pkey" PRIMARY KEY ("ownerId","id")
);

-- CreateTable
CREATE TABLE "numismatics"."CoinPhoto" (
    "ownerId" TEXT NOT NULL,
    "id" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "state" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "orientation" INTEGER NOT NULL,
    "role" TEXT,
    "ordinal" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "preview" BOOLEAN NOT NULL DEFAULT false,
    "retryAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoinPhoto_pkey" PRIMARY KEY ("ownerId","id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CoinArchive_ownerId_key" ON "numismatics"."CoinArchive"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "Coin_ownerId_number_key" ON "numismatics"."Coin"("ownerId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "CoinPlacement_ownerId_coinId_original_key" ON "numismatics"."CoinPlacement"("ownerId", "coinId", "original") WHERE ("until" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "CoinBatch_ownerId_command_key" ON "numismatics"."CoinBatch"("ownerId", "command");

-- AddForeignKey
ALTER TABLE "numismatics"."CoinArchive" ADD CONSTRAINT "CoinArchive_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "core"."users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "numismatics"."CoinPlace" ADD CONSTRAINT "CoinPlace_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "numismatics"."CoinArchive"("ownerId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "numismatics"."CoinPlace" ADD CONSTRAINT "CoinPlace_ownerId_parentId_fkey" FOREIGN KEY ("ownerId", "parentId") REFERENCES "numismatics"."CoinPlace"("ownerId", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "numismatics"."Coin" ADD CONSTRAINT "Coin_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "numismatics"."CoinArchive"("ownerId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "numismatics"."CoinPlacement" ADD CONSTRAINT "CoinPlacement_ownerId_coinId_fkey" FOREIGN KEY ("ownerId", "coinId") REFERENCES "numismatics"."Coin"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "numismatics"."CoinPlacement" ADD CONSTRAINT "CoinPlacement_ownerId_placeId_fkey" FOREIGN KEY ("ownerId", "placeId") REFERENCES "numismatics"."CoinPlace"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "numismatics"."CoinCorrection" ADD CONSTRAINT "CoinCorrection_ownerId_coinId_fkey" FOREIGN KEY ("ownerId", "coinId") REFERENCES "numismatics"."Coin"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "numismatics"."CoinBatch" ADD CONSTRAINT "CoinBatch_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "numismatics"."CoinArchive"("ownerId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "numismatics"."CoinBatch" ADD CONSTRAINT "CoinBatch_ownerId_placeId_fkey" FOREIGN KEY ("ownerId", "placeId") REFERENCES "numismatics"."CoinPlace"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "numismatics"."CoinBatch" ADD CONSTRAINT "CoinBatch_ownerId_coinId_fkey" FOREIGN KEY ("ownerId", "coinId") REFERENCES "numismatics"."Coin"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "numismatics"."CoinPhoto" ADD CONSTRAINT "CoinPhoto_ownerId_batchId_fkey" FOREIGN KEY ("ownerId", "batchId") REFERENCES "numismatics"."CoinBatch"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE numismatics."CoinArchive" ADD CHECK (singleton = 1);
ALTER TABLE numismatics."CoinBatch" ADD CHECK (
  (kind = 'place' AND "placeId" IS NOT NULL AND "coinId" IS NULL) OR
  (kind = 'append' AND "coinId" IS NOT NULL AND "placeId" IS NULL) OR
  (kind = 'new' AND ((command IS NULL AND "coinId" IS NULL) OR (command IS NOT NULL AND "coinId" = id AND "coinId" IS NOT NULL)))
);
ALTER TABLE numismatics."CoinPhoto" ADD CHECK (state IN ('pending','ready','attached','discard','removed'));
