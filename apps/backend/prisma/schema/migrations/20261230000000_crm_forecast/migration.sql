ALTER TABLE "crm_leads" ADD COLUMN "expectedClosing" TIMESTAMP(3);
CREATE INDEX "crm_leads_companyId_expectedClosing_idx" ON "crm_leads"("companyId", "expectedClosing");
