-- AlterTable
ALTER TABLE "finance"."catalog_choices" DROP CONSTRAINT "catalog_choices_pkey",
ADD COLUMN     "category" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "categoryKey" TEXT NOT NULL DEFAULT '',
ADD CONSTRAINT "catalog_choices_pkey" PRIMARY KEY ("ownerId", "group", "categoryKey", "nameKey");

-- Keep existing places and carry favorites into categories where they were used.
INSERT INTO "finance"."catalog_choices"
    ("ownerId", "group", "category", "categoryKey", "nameKey", "value", "favorite")
SELECT DISTINCT ON (operation."ownerId", lower(normalize(operation."category")), place."nameKey")
    operation."ownerId", 'merchant', operation."category", lower(normalize(operation."category")),
    place."nameKey", place."value", place."favorite"
FROM "finance"."operations" AS operation
JOIN "finance"."catalog_choices" AS place
    ON place."ownerId" = operation."ownerId"
    AND place."group" = 'merchant'
    AND place."categoryKey" = ''
    AND place."nameKey" = lower(normalize(operation."merchant"))
WHERE operation."kind" = 'expense' AND operation."category" IS NOT NULL
    AND btrim(operation."category") <> ''
ORDER BY operation."ownerId", lower(normalize(operation."category")), place."nameKey",
    operation."occurredAt" DESC, operation."id" DESC;
