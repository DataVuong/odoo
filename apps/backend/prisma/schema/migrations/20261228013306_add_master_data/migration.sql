-- CreateTable
CREATE TABLE "res_partners" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "parentId" UUID,
    "name" TEXT NOT NULL,
    "isCompany" BOOLEAN NOT NULL DEFAULT true,
    "isCustomer" BOOLEAN NOT NULL DEFAULT true,
    "isVendor" BOOLEAN NOT NULL DEFAULT false,
    "isEmployee" BOOLEAN NOT NULL DEFAULT false,
    "taxCode" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "street" TEXT,
    "city" TEXT,
    "country" TEXT NOT NULL DEFAULT 'VN',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "res_partners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "res_partner_addresses" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "partnerId" UUID NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'other',
    "label" TEXT NOT NULL,
    "street" TEXT NOT NULL,
    "city" TEXT,
    "phone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "res_partner_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_categories" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "parentId" UUID,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "uoms" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Unit',
    "ratio" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "uomType" TEXT NOT NULL DEFAULT 'reference',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "uoms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_templates" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "productType" TEXT NOT NULL DEFAULT 'storable',
    "categoryId" UUID,
    "uomId" UUID NOT NULL,
    "listPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "standardCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "defaultTaxIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sku" TEXT,
    "barcode" TEXT,
    "description" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_variants" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "templateId" UUID NOT NULL,
    "sku" TEXT,
    "barcode" TEXT,
    "attributes" JSONB NOT NULL DEFAULT '{}',
    "priceExtra" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricelists" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pricelists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricelist_items" (
    "id" UUID NOT NULL,
    "pricelistId" UUID NOT NULL,
    "templateId" UUID,
    "minQuantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "fixedPrice" DOUBLE PRECISION,
    "discountPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "dateStart" TIMESTAMP(3),
    "dateEnd" TIMESTAMP(3),

    CONSTRAINT "pricelist_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_taxes" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "rate" DOUBLE PRECISION NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'sale',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_taxes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "res_currencies" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "rateToBase" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "res_currencies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "res_partners_companyId_isArchived_idx" ON "res_partners"("companyId", "isArchived");

-- CreateIndex
CREATE INDEX "res_partners_companyId_isCustomer_idx" ON "res_partners"("companyId", "isCustomer");

-- CreateIndex
CREATE INDEX "res_partners_companyId_isVendor_idx" ON "res_partners"("companyId", "isVendor");

-- CreateIndex
CREATE INDEX "res_partner_addresses_partnerId_idx" ON "res_partner_addresses"("partnerId");

-- CreateIndex
CREATE INDEX "product_categories_companyId_idx" ON "product_categories"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "product_categories_companyId_name_key" ON "product_categories"("companyId", "name");

-- CreateIndex
CREATE INDEX "uoms_companyId_idx" ON "uoms"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "uoms_companyId_name_key" ON "uoms"("companyId", "name");

-- CreateIndex
CREATE INDEX "product_templates_companyId_isArchived_idx" ON "product_templates"("companyId", "isArchived");

-- CreateIndex
CREATE INDEX "product_templates_companyId_productType_idx" ON "product_templates"("companyId", "productType");

-- CreateIndex
CREATE INDEX "product_variants_templateId_idx" ON "product_variants"("templateId");

-- CreateIndex
CREATE INDEX "product_variants_companyId_idx" ON "product_variants"("companyId");

-- CreateIndex
CREATE INDEX "pricelists_companyId_idx" ON "pricelists"("companyId");

-- CreateIndex
CREATE INDEX "pricelist_items_pricelistId_idx" ON "pricelist_items"("pricelistId");

-- CreateIndex
CREATE INDEX "account_taxes_companyId_idx" ON "account_taxes"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "account_taxes_companyId_name_type_key" ON "account_taxes"("companyId", "name", "type");

-- CreateIndex
CREATE UNIQUE INDEX "res_currencies_code_key" ON "res_currencies"("code");

-- AddForeignKey
ALTER TABLE "res_partners" ADD CONSTRAINT "res_partners_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "res_partners"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "res_partner_addresses" ADD CONSTRAINT "res_partner_addresses_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "res_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_templates" ADD CONSTRAINT "product_templates_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "product_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_templates" ADD CONSTRAINT "product_templates_uomId_fkey" FOREIGN KEY ("uomId") REFERENCES "uoms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "product_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pricelist_items" ADD CONSTRAINT "pricelist_items_pricelistId_fkey" FOREIGN KEY ("pricelistId") REFERENCES "pricelists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pricelist_items" ADD CONSTRAINT "pricelist_items_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "product_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
