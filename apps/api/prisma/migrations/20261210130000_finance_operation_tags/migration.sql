CREATE TABLE "finance"."tags" (
    "ownerId" TEXT NOT NULL,
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    CONSTRAINT "tags_pkey" PRIMARY KEY ("ownerId", "id"),
    CONSTRAINT "tags_ownerId_fkey" FOREIGN KEY ("ownerId")
        REFERENCES "core"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "tags_ownerId_nameKey_key" ON "finance"."tags" ("ownerId", "nameKey");

CREATE TABLE "finance"."operation_tags" (
    "ownerId" TEXT NOT NULL,
    "operationId" UUID NOT NULL,
    "tagId" UUID NOT NULL,
    CONSTRAINT "operation_tags_pkey" PRIMARY KEY ("ownerId", "operationId", "tagId"),
    CONSTRAINT "operation_tags_ownerId_operationId_fkey" FOREIGN KEY ("ownerId", "operationId")
        REFERENCES "finance"."operations"("ownerId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "operation_tags_ownerId_tagId_fkey" FOREIGN KEY ("ownerId", "tagId")
        REFERENCES "finance"."tags"("ownerId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "operation_tags_ownerId_tagId_operationId_idx"
    ON "finance"."operation_tags" ("ownerId", "tagId", "operationId");
