-- CreateTable
CREATE TABLE "mail_activity_types" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "defaultSummary" TEXT,
    "delayDays" INTEGER NOT NULL DEFAULT 0,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mail_activity_types_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mail_activity_types_companyId_idx" ON "mail_activity_types"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "mail_activity_types_companyId_name_key" ON "mail_activity_types"("companyId", "name");
