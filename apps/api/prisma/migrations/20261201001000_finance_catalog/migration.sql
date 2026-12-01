-- CreateEnum
CREATE TYPE "finance"."FinanceCatalogGroup" AS ENUM ('expense', 'income', 'merchant');

-- CreateTable
CREATE TABLE "finance"."catalog_choices" (
    "ownerId" TEXT NOT NULL,
    "group" "finance"."FinanceCatalogGroup" NOT NULL,
    "nameKey" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "favorite" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "catalog_choices_pkey" PRIMARY KEY ("ownerId","group","nameKey")
);

-- AddForeignKey
ALTER TABLE "finance"."catalog_choices" ADD CONSTRAINT "catalog_choices_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "core"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

