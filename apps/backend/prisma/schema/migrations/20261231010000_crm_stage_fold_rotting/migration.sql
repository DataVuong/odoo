-- AlterTable
ALTER TABLE "crm_stages"
ADD COLUMN "fold" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "rottingDays" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "crm_leads"
ADD COLUMN "stageChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "crm_leads" SET "stageChangedAt" = COALESCE("updatedAt", "createdAt", CURRENT_TIMESTAMP);
