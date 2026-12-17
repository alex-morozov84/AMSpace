CREATE TABLE finance.deduction_links (
    "ownerId" TEXT NOT NULL,
    "expenseCategoryId" UUID NOT NULL,
    "incomeCategoryId" UUID,
    "incomeGroupId" UUID,
    CONSTRAINT "deduction_links_pkey" PRIMARY KEY ("ownerId", "expenseCategoryId"),
    CONSTRAINT "deduction_links_single_target_check"
      CHECK (num_nonnulls("incomeCategoryId", "incomeGroupId") = 1),
    CONSTRAINT "deduction_links_ownerId_fkey"
      FOREIGN KEY ("ownerId") REFERENCES "core"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "deduction_links_ownerId_expenseCategoryId_fkey"
      FOREIGN KEY ("ownerId", "expenseCategoryId") REFERENCES finance.catalog_choices("ownerId", "id") ON DELETE NO ACTION ON UPDATE CASCADE,
    CONSTRAINT "deduction_links_ownerId_incomeCategoryId_fkey"
      FOREIGN KEY ("ownerId", "incomeCategoryId") REFERENCES finance.catalog_choices("ownerId", "id") ON DELETE NO ACTION ON UPDATE CASCADE,
    CONSTRAINT "deduction_links_ownerId_incomeGroupId_fkey"
      FOREIGN KEY ("ownerId", "incomeGroupId") REFERENCES finance.category_groups("ownerId", "id") ON DELETE NO ACTION ON UPDATE CASCADE
);

CREATE INDEX "deduction_links_ownerId_incomeCategoryId_idx"
  ON finance.deduction_links("ownerId", "incomeCategoryId");
CREATE INDEX "deduction_links_ownerId_incomeGroupId_idx"
  ON finance.deduction_links("ownerId", "incomeGroupId");
