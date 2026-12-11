CREATE TABLE "finance"."category_groups" (
    "ownerId" TEXT NOT NULL,
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    CONSTRAINT "category_groups_pkey" PRIMARY KEY ("ownerId", "id"),
    CONSTRAINT "category_groups_ownerId_fkey" FOREIGN KEY ("ownerId")
        REFERENCES "core"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "category_groups_ownerId_nameKey_key"
    ON "finance"."category_groups" ("ownerId", "nameKey");

ALTER TABLE "finance"."catalog_choices"
    ADD COLUMN "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    ADD COLUMN "groupId" UUID,
    ADD COLUMN "archived" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "unlinked" BOOLEAN NOT NULL DEFAULT false,
    ADD CONSTRAINT "catalog_choices_ownerId_groupId_fkey"
        FOREIGN KEY ("ownerId", "groupId")
        REFERENCES "finance"."category_groups"("ownerId", "id")
        ON DELETE NO ACTION ON UPDATE CASCADE DEFERRABLE INITIALLY DEFERRED;

CREATE UNIQUE INDEX "catalog_choices_ownerId_id_key"
    ON "finance"."catalog_choices" ("ownerId", "id");
CREATE INDEX "catalog_choices_ownerId_group_groupId_idx"
    ON "finance"."catalog_choices" ("ownerId", "group", "groupId");
CREATE INDEX "catalog_choices_ownerId_group_nameKey_categoryKey_idx"
    ON "finance"."catalog_choices" ("ownerId", "group", "nameKey", "categoryKey");

-- Earlier versions allowed links to categories typed directly into an operation.
INSERT INTO "finance"."catalog_choices" ("ownerId", "group", "nameKey", "value")
SELECT DISTINCT ON ("ownerId", "categoryKey")
    "ownerId", 'expense', "categoryKey", "category"
FROM "finance"."catalog_choices"
WHERE "group" = 'merchant' AND "categoryKey" <> '' AND btrim("category") <> ''
ORDER BY "ownerId", "categoryKey", "category" COLLATE "C"
ON CONFLICT ("ownerId", "group", "categoryKey", "nameKey") DO NOTHING;
