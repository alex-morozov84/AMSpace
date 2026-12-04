ALTER TABLE "finance"."attachments"
  ADD COLUMN "previewKeys" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "previewReady" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "previewAfter" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "previewAttempts" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "attachments_state_previewAfter_idx"
  ON "finance"."attachments" ("state", "previewAfter");

CREATE OR REPLACE FUNCTION "finance"."queue_attachment_removal"() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  INSERT INTO "finance"."attachment_removals" ("storageKey")
  VALUES (OLD."storageKey")
  ON CONFLICT ("storageKey") DO NOTHING;
  INSERT INTO "finance"."attachment_removals" ("storageKey", "removedAt")
  SELECT unnest(OLD."previewKeys"), greatest(OLD."previewAfter", CURRENT_TIMESTAMP)
  ON CONFLICT ("storageKey") DO UPDATE
    SET "removedAt" = greatest("attachment_removals"."removedAt", EXCLUDED."removedAt");
  RETURN OLD;
END;
$$;
