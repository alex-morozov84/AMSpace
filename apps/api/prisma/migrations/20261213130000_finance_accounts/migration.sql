BEGIN;
ALTER TABLE finance.accounts
  ADD COLUMN "accountType" TEXT NOT NULL DEFAULT 'other',
  ADD COLUMN "allowExpense" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "allowIncome" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "details" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE finance.account_groups ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

-- Ungrouped accounts share a single namespace, even though groupId is nullable.
CREATE UNIQUE INDEX "accounts_ownerId_groupId_nameKey_key"
  ON finance.accounts ("ownerId", "groupId", "nameKey") NULLS NOT DISTINCT;
DROP INDEX finance."accounts_ownerId_nameKey_key";
COMMIT;
