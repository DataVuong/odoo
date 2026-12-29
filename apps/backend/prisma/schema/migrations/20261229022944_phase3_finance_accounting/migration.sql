-- CreateTable
CREATE TABLE "account_accounts" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "accountType" TEXT NOT NULL,
    "reconcile" BOOLEAN NOT NULL DEFAULT false,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_journals" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "journalType" TEXT NOT NULL,
    "defaultAccountId" UUID,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_journals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_moves" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "moveType" TEXT NOT NULL DEFAULT 'out_invoice',
    "state" TEXT NOT NULL DEFAULT 'draft',
    "paymentState" TEXT NOT NULL DEFAULT 'not_paid',
    "journalId" UUID NOT NULL,
    "partnerId" UUID,
    "invoiceDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueDate" TIMESTAMP(3),
    "ref" TEXT,
    "sourceModel" TEXT,
    "sourceId" UUID,
    "reversalOfId" UUID,
    "amountUntaxed" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "amountTax" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "amountTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "amountResidual" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "note" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_moves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_move_lines" (
    "id" UUID NOT NULL,
    "moveId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "partnerId" UUID,
    "productId" UUID,
    "name" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "unitPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "taxRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "debit" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "credit" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "reconciled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_move_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_payments" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "moveId" UUID,
    "journalId" UUID NOT NULL,
    "partnerId" UUID,
    "paymentType" TEXT NOT NULL DEFAULT 'inbound',
    "amount" DOUBLE PRECISION NOT NULL,
    "paymentDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ref" TEXT,
    "state" TEXT NOT NULL DEFAULT 'posted',
    "paymentMoveId" UUID,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bank_statements" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "journalId" UUID NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "balanceStart" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "balanceEnd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "state" TEXT NOT NULL DEFAULT 'open',
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bank_statements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bank_statement_lines" (
    "id" UUID NOT NULL,
    "statementId" UUID NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "label" TEXT NOT NULL,
    "partnerName" TEXT,
    "amount" DOUBLE PRECISION NOT NULL,
    "ref" TEXT,
    "isReconciled" BOOLEAN NOT NULL DEFAULT false,
    "matchedPaymentId" UUID,
    "matchedMoveId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bank_statement_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_expense_sheets" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "employeeId" UUID NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'draft',
    "totalAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "accountingMoveId" UUID,
    "paymentMoveId" UUID,
    "approvedBy" UUID,
    "approvedAt" TIMESTAMP(3),
    "note" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hr_expense_sheets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_expenses" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "employeeId" UUID NOT NULL,
    "sheetId" UUID,
    "category" TEXT NOT NULL DEFAULT 'Công tác phí',
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amount" DOUBLE PRECISION NOT NULL,
    "paidBy" TEXT NOT NULL DEFAULT 'employee',
    "state" TEXT NOT NULL DEFAULT 'draft',
    "receiptUrl" TEXT,
    "documentFileId" UUID,
    "description" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hr_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_folders" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "parentId" UUID,
    "description" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_folders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_files" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "folderId" UUID,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'application/pdf',
    "sizeBytes" INTEGER NOT NULL DEFAULT 0,
    "contentBase64" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "shareToken" TEXT,
    "shareExpiresAt" TIMESTAMP(3),
    "linkedModel" TEXT,
    "linkedId" UUID,
    "sha256" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_versions" (
    "id" UUID NOT NULL,
    "fileId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "contentBase64" TEXT NOT NULL,
    "sha256" TEXT,
    "createdBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sign_templates" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sourceFileName" TEXT NOT NULL,
    "pdfBase64" TEXT NOT NULL,
    "fields" JSONB NOT NULL DEFAULT '[]',
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sign_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sign_requests" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "templateId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'sent',
    "signerName" TEXT NOT NULL,
    "signerEmail" TEXT NOT NULL,
    "signerRole" TEXT NOT NULL DEFAULT 'Khách hàng',
    "token" UUID NOT NULL,
    "fieldValues" JSONB NOT NULL DEFAULT '{}',
    "signedAt" TIMESTAMP(3),
    "signedPdfBase64" TEXT,
    "signedSha256" TEXT,
    "signedDocumentId" UUID,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sign_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "spreadsheet_workbooks" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isTemplate" BOOLEAN NOT NULL DEFAULT false,
    "isDashboardPinned" BOOLEAN NOT NULL DEFAULT false,
    "sheets" JSONB NOT NULL DEFAULT '[]',
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "spreadsheet_workbooks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equity_share_classes" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "votingRights" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "liquidationPreference" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "pricePerShare" DOUBLE PRECISION NOT NULL DEFAULT 10000,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "equity_share_classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equity_shareholders" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "partnerId" UUID,
    "shareholderType" TEXT NOT NULL DEFAULT 'founder',
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "equity_shareholders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equity_transactions" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "transactionType" TEXT NOT NULL DEFAULT 'issuance',
    "shareClassId" UUID NOT NULL,
    "shareholderId" UUID NOT NULL,
    "targetShareholderId" UUID,
    "shares" DOUBLE PRECISION NOT NULL,
    "pricePerShare" DOUBLE PRECISION NOT NULL DEFAULT 10000,
    "totalAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "transactionDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "roundName" TEXT,
    "note" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "equity_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equity_option_grants" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "shareholderId" UUID NOT NULL,
    "shareClassId" UUID NOT NULL,
    "totalOptions" DOUBLE PRECISION NOT NULL,
    "strikePrice" DOUBLE PRECISION NOT NULL DEFAULT 10000,
    "grantDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vestingMonths" INTEGER NOT NULL DEFAULT 48,
    "cliffMonths" INTEGER NOT NULL DEFAULT 12,
    "exercisedOptions" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "state" TEXT NOT NULL DEFAULT 'active',
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "equity_option_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "esg_emission_entries" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "period" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "activityLabel" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'kWh',
    "emissionFactor" DOUBLE PRECISION NOT NULL DEFAULT 0.6766,
    "co2eKg" DOUBLE PRECISION NOT NULL,
    "sourceMoveId" UUID,
    "note" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "esg_emission_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "esg_metrics" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "period" TEXT NOT NULL,
    "pillar" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "targetValue" DOUBLE PRECISION,
    "note" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "esg_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "account_accounts_companyId_accountType_idx" ON "account_accounts"("companyId", "accountType");

-- CreateIndex
CREATE UNIQUE INDEX "account_accounts_companyId_code_key" ON "account_accounts"("companyId", "code");

-- CreateIndex
CREATE INDEX "account_journals_companyId_journalType_idx" ON "account_journals"("companyId", "journalType");

-- CreateIndex
CREATE UNIQUE INDEX "account_journals_companyId_code_key" ON "account_journals"("companyId", "code");

-- CreateIndex
CREATE INDEX "account_moves_companyId_moveType_state_idx" ON "account_moves"("companyId", "moveType", "state");

-- CreateIndex
CREATE INDEX "account_moves_companyId_partnerId_idx" ON "account_moves"("companyId", "partnerId");

-- CreateIndex
CREATE INDEX "account_moves_companyId_sourceModel_sourceId_idx" ON "account_moves"("companyId", "sourceModel", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "account_moves_companyId_code_key" ON "account_moves"("companyId", "code");

-- CreateIndex
CREATE INDEX "account_move_lines_moveId_idx" ON "account_move_lines"("moveId");

-- CreateIndex
CREATE INDEX "account_move_lines_accountId_idx" ON "account_move_lines"("accountId");

-- CreateIndex
CREATE INDEX "account_payments_companyId_moveId_idx" ON "account_payments"("companyId", "moveId");

-- CreateIndex
CREATE UNIQUE INDEX "account_payments_companyId_code_key" ON "account_payments"("companyId", "code");

-- CreateIndex
CREATE INDEX "bank_statements_companyId_journalId_idx" ON "bank_statements"("companyId", "journalId");

-- CreateIndex
CREATE INDEX "bank_statement_lines_statementId_idx" ON "bank_statement_lines"("statementId");

-- CreateIndex
CREATE INDEX "hr_expense_sheets_companyId_state_idx" ON "hr_expense_sheets"("companyId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "hr_expense_sheets_companyId_code_key" ON "hr_expense_sheets"("companyId", "code");

-- CreateIndex
CREATE INDEX "hr_expenses_companyId_state_idx" ON "hr_expenses"("companyId", "state");

-- CreateIndex
CREATE INDEX "hr_expenses_sheetId_idx" ON "hr_expenses"("sheetId");

-- CreateIndex
CREATE INDEX "document_folders_companyId_idx" ON "document_folders"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "document_folders_companyId_name_key" ON "document_folders"("companyId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "document_files_shareToken_key" ON "document_files"("shareToken");

-- CreateIndex
CREATE INDEX "document_files_companyId_folderId_isArchived_idx" ON "document_files"("companyId", "folderId", "isArchived");

-- CreateIndex
CREATE INDEX "document_versions_fileId_version_idx" ON "document_versions"("fileId", "version");

-- CreateIndex
CREATE INDEX "sign_templates_companyId_isArchived_idx" ON "sign_templates"("companyId", "isArchived");

-- CreateIndex
CREATE UNIQUE INDEX "sign_requests_token_key" ON "sign_requests"("token");

-- CreateIndex
CREATE INDEX "sign_requests_companyId_state_idx" ON "sign_requests"("companyId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "sign_requests_companyId_code_key" ON "sign_requests"("companyId", "code");

-- CreateIndex
CREATE INDEX "spreadsheet_workbooks_companyId_isArchived_idx" ON "spreadsheet_workbooks"("companyId", "isArchived");

-- CreateIndex
CREATE INDEX "equity_share_classes_companyId_idx" ON "equity_share_classes"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "equity_share_classes_companyId_code_key" ON "equity_share_classes"("companyId", "code");

-- CreateIndex
CREATE INDEX "equity_shareholders_companyId_idx" ON "equity_shareholders"("companyId");

-- CreateIndex
CREATE INDEX "equity_transactions_companyId_transactionType_idx" ON "equity_transactions"("companyId", "transactionType");

-- CreateIndex
CREATE UNIQUE INDEX "equity_transactions_companyId_code_key" ON "equity_transactions"("companyId", "code");

-- CreateIndex
CREATE INDEX "equity_option_grants_companyId_idx" ON "equity_option_grants"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "equity_option_grants_companyId_code_key" ON "equity_option_grants"("companyId", "code");

-- CreateIndex
CREATE INDEX "esg_emission_entries_companyId_period_scope_idx" ON "esg_emission_entries"("companyId", "period", "scope");

-- CreateIndex
CREATE INDEX "esg_metrics_companyId_period_pillar_idx" ON "esg_metrics"("companyId", "period", "pillar");

-- AddForeignKey
ALTER TABLE "account_journals" ADD CONSTRAINT "account_journals_defaultAccountId_fkey" FOREIGN KEY ("defaultAccountId") REFERENCES "account_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_moves" ADD CONSTRAINT "account_moves_journalId_fkey" FOREIGN KEY ("journalId") REFERENCES "account_journals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_move_lines" ADD CONSTRAINT "account_move_lines_moveId_fkey" FOREIGN KEY ("moveId") REFERENCES "account_moves"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_move_lines" ADD CONSTRAINT "account_move_lines_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "account_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_payments" ADD CONSTRAINT "account_payments_moveId_fkey" FOREIGN KEY ("moveId") REFERENCES "account_moves"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_payments" ADD CONSTRAINT "account_payments_journalId_fkey" FOREIGN KEY ("journalId") REFERENCES "account_journals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_statements" ADD CONSTRAINT "bank_statements_journalId_fkey" FOREIGN KEY ("journalId") REFERENCES "account_journals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_statement_lines" ADD CONSTRAINT "bank_statement_lines_statementId_fkey" FOREIGN KEY ("statementId") REFERENCES "bank_statements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_expenses" ADD CONSTRAINT "hr_expenses_sheetId_fkey" FOREIGN KEY ("sheetId") REFERENCES "hr_expense_sheets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_files" ADD CONSTRAINT "document_files_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "document_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "document_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sign_requests" ADD CONSTRAINT "sign_requests_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "sign_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equity_transactions" ADD CONSTRAINT "equity_transactions_shareClassId_fkey" FOREIGN KEY ("shareClassId") REFERENCES "equity_share_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equity_transactions" ADD CONSTRAINT "equity_transactions_shareholderId_fkey" FOREIGN KEY ("shareholderId") REFERENCES "equity_shareholders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equity_option_grants" ADD CONSTRAINT "equity_option_grants_shareholderId_fkey" FOREIGN KEY ("shareholderId") REFERENCES "equity_shareholders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equity_option_grants" ADD CONSTRAINT "equity_option_grants_shareClassId_fkey" FOREIGN KEY ("shareClassId") REFERENCES "equity_share_classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
