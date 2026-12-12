BEGIN;

-- DropForeignKey
ALTER TABLE "finance"."catalog_choices" DROP CONSTRAINT "catalog_choices_ownerId_groupId_fkey";

-- DropIndex
DROP INDEX "finance"."category_groups_ownerId_nameKey_key";

-- AlterTable
ALTER TABLE "finance"."category_groups" ADD COLUMN     "kind" "finance"."FinanceCatalogGroup" NOT NULL DEFAULT 'expense';

-- CreateIndex
CREATE UNIQUE INDEX "category_groups_ownerId_kind_nameKey_key" ON "finance"."category_groups"("ownerId", "kind", "nameKey");

-- CreateIndex
CREATE UNIQUE INDEX "category_groups_ownerId_kind_id_key" ON "finance"."category_groups"("ownerId", "kind", "id");

-- AddForeignKey
ALTER TABLE "finance"."catalog_choices" ADD CONSTRAINT "catalog_choices_ownerId_group_groupId_fkey" FOREIGN KEY ("ownerId", "group", "groupId") REFERENCES "finance"."category_groups"("ownerId", "kind", "id") ON DELETE NO ACTION ON UPDATE CASCADE DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE "finance"."category_groups" ADD CONSTRAINT "category_groups_kind_check"
    CHECK ("kind" IN ('expense', 'income'));

COMMIT;
