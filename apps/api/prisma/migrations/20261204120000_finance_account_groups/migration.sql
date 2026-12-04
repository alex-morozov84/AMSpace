CREATE TABLE "finance"."account_groups" (
    "ownerId" TEXT NOT NULL,
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    CONSTRAINT "account_groups_pkey" PRIMARY KEY ("ownerId", "id")
);

CREATE UNIQUE INDEX "account_groups_ownerId_nameKey_key"
    ON "finance"."account_groups" ("ownerId", "nameKey");

ALTER TABLE "finance"."accounts" ADD COLUMN "groupId" UUID;
ALTER TABLE "finance"."balances" ADD COLUMN "groupId" UUID;

ALTER TABLE "finance"."account_groups" ADD CONSTRAINT "account_groups_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "core"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "finance"."accounts" ADD CONSTRAINT "accounts_ownerId_groupId_fkey"
    FOREIGN KEY ("ownerId", "groupId") REFERENCES "finance"."account_groups"("ownerId", "id")
    ON DELETE NO ACTION ON UPDATE CASCADE DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE "finance"."balances" ADD CONSTRAINT "balances_ownerId_groupId_fkey"
    FOREIGN KEY ("ownerId", "groupId") REFERENCES "finance"."account_groups"("ownerId", "id")
    ON DELETE NO ACTION ON UPDATE CASCADE DEFERRABLE INITIALLY DEFERRED;
