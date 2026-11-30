-- AlterTable
ALTER TABLE "finance"."operations" ADD COLUMN     "receiptLinks" TEXT[] DEFAULT ARRAY[]::TEXT[];

