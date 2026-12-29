-- CreateTable
CREATE TABLE "stock_warehouses" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "valuation" TEXT NOT NULL DEFAULT 'avco',
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_warehouses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_locations" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "warehouseId" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "usage" TEXT NOT NULL DEFAULT 'internal',
    "parentId" UUID,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_lots" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "expiryDate" TIMESTAMP(3),
    "note" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_lots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_pickings" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "pickingType" TEXT NOT NULL DEFAULT 'IN',
    "state" TEXT NOT NULL DEFAULT 'draft',
    "partnerId" UUID,
    "locationId" UUID NOT NULL,
    "locationDestId" UUID NOT NULL,
    "scheduledDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "doneDate" TIMESTAMP(3),
    "origin" TEXT,
    "sourceModel" TEXT,
    "sourceId" UUID,
    "note" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_pickings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_moves" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "pickingId" UUID,
    "productionId" UUID,
    "productId" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "locationId" UUID NOT NULL,
    "locationDestId" UUID NOT NULL,
    "lotId" UUID,
    "demandQty" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "doneQty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unitCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "state" TEXT NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_moves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_quants" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "locationId" UUID NOT NULL,
    "lotId" UUID,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "reservedQty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unitCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_quants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_reordering_rules" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "locationId" UUID NOT NULL,
    "minQty" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "maxQty" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "qtyMultiple" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_reordering_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_vendor_pricelists" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "partnerId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "minQty" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "price" DOUBLE PRECISION NOT NULL,
    "leadTimeDays" INTEGER NOT NULL DEFAULT 3,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "purchase_vendor_pricelists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_requisitions" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "requisitionType" TEXT NOT NULL DEFAULT 'blanket',
    "state" TEXT NOT NULL DEFAULT 'draft',
    "partnerId" UUID,
    "dateEnd" TIMESTAMP(3),
    "note" TEXT,
    "lines" JSONB NOT NULL DEFAULT '[]',
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "purchase_requisitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_orders" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "partnerId" UUID NOT NULL,
    "requisitionId" UUID,
    "state" TEXT NOT NULL DEFAULT 'rfq',
    "orderDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expectedDate" TIMESTAMP(3),
    "amountUntaxed" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "amountTax" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "amountTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "note" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_order_lines" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "receivedQty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "billedQty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unitPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "taxRate" DOUBLE PRECISION NOT NULL DEFAULT 10,
    "subtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "taxAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_order_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mrp_workcenters" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "costPerHour" DOUBLE PRECISION NOT NULL DEFAULT 200000,
    "efficiency" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mrp_workcenters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mrp_boms" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "productId" UUID NOT NULL,
    "productQty" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "byproducts" JSONB NOT NULL DEFAULT '[]',
    "note" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mrp_boms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mrp_bom_lines" (
    "id" UUID NOT NULL,
    "bomId" UUID NOT NULL,
    "componentProductId" UUID NOT NULL,
    "componentName" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mrp_bom_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mrp_routing_operations" (
    "id" UUID NOT NULL,
    "bomId" UUID NOT NULL,
    "workcenterId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 10,
    "durationMinutes" DOUBLE PRECISION NOT NULL DEFAULT 30,
    "instructions" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mrp_routing_operations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mrp_productions" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "productId" UUID NOT NULL,
    "bomId" UUID NOT NULL,
    "qtyToProduce" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "qtyProduced" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "state" TEXT NOT NULL DEFAULT 'draft',
    "scheduledDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "unitCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "note" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mrp_productions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mrp_workorders" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "productionId" UUID NOT NULL,
    "workcenterId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 10,
    "state" TEXT NOT NULL DEFAULT 'pending',
    "durationExpectedMin" DOUBLE PRECISION NOT NULL DEFAULT 30,
    "durationActualMin" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "qtyProduced" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "qtyScrap" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "instructions" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mrp_workorders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mrp_ecos" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "bomId" UUID NOT NULL,
    "ecoType" TEXT NOT NULL DEFAULT 'bom_change',
    "stage" TEXT NOT NULL DEFAULT 'new',
    "proposedChanges" JSONB NOT NULL DEFAULT '[]',
    "newBomId" UUID,
    "description" TEXT,
    "appliedAt" TIMESTAMP(3),
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mrp_ecos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quality_points" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "triggerOperation" TEXT NOT NULL DEFAULT 'picking_in',
    "productId" UUID,
    "checkType" TEXT NOT NULL DEFAULT 'pass_fail',
    "normMin" DOUBLE PRECISION,
    "normMax" DOUBLE PRECISION,
    "normUnit" TEXT,
    "instructions" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quality_points_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quality_checks" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "pointId" UUID NOT NULL,
    "pickingId" UUID,
    "productionId" UUID,
    "productId" UUID,
    "checkType" TEXT NOT NULL DEFAULT 'pass_fail',
    "state" TEXT NOT NULL DEFAULT 'pending',
    "measuredValue" DOUBLE PRECISION,
    "photoUrl" TEXT,
    "note" TEXT,
    "checkedAt" TIMESTAMP(3),
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quality_checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quality_alerts" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "checkId" UUID,
    "productId" UUID,
    "stage" TEXT NOT NULL DEFAULT 'new',
    "priority" INTEGER NOT NULL DEFAULT 2,
    "rootCause" TEXT,
    "correctiveAction" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quality_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_equipments" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "serialNumber" TEXT,
    "category" TEXT NOT NULL DEFAULT 'Máy móc sản xuất',
    "workcenterId" UUID,
    "location" TEXT,
    "preventiveIntervalDays" INTEGER NOT NULL DEFAULT 30,
    "nextMaintenanceDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'operational',
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_equipments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_requests" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "equipmentId" UUID NOT NULL,
    "requestType" TEXT NOT NULL DEFAULT 'corrective',
    "stage" TEXT NOT NULL DEFAULT 'new',
    "priority" INTEGER NOT NULL DEFAULT 2,
    "scheduledDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "durationHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "description" TEXT,
    "customFields" JSONB NOT NULL DEFAULT '{}',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "stock_warehouses_companyId_idx" ON "stock_warehouses"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "stock_warehouses_companyId_code_key" ON "stock_warehouses"("companyId", "code");

-- CreateIndex
CREATE INDEX "stock_locations_companyId_usage_idx" ON "stock_locations"("companyId", "usage");

-- CreateIndex
CREATE UNIQUE INDEX "stock_locations_companyId_code_key" ON "stock_locations"("companyId", "code");

-- CreateIndex
CREATE INDEX "stock_lots_companyId_productId_idx" ON "stock_lots"("companyId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "stock_lots_companyId_productId_name_key" ON "stock_lots"("companyId", "productId", "name");

-- CreateIndex
CREATE INDEX "stock_pickings_companyId_pickingType_state_idx" ON "stock_pickings"("companyId", "pickingType", "state");

-- CreateIndex
CREATE INDEX "stock_pickings_companyId_sourceModel_sourceId_idx" ON "stock_pickings"("companyId", "sourceModel", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "stock_pickings_companyId_code_key" ON "stock_pickings"("companyId", "code");

-- CreateIndex
CREATE INDEX "stock_moves_pickingId_idx" ON "stock_moves"("pickingId");

-- CreateIndex
CREATE INDEX "stock_moves_productionId_idx" ON "stock_moves"("productionId");

-- CreateIndex
CREATE INDEX "stock_moves_companyId_productId_idx" ON "stock_moves"("companyId", "productId");

-- CreateIndex
CREATE INDEX "stock_quants_companyId_productId_locationId_idx" ON "stock_quants"("companyId", "productId", "locationId");

-- CreateIndex
CREATE INDEX "stock_quants_companyId_locationId_idx" ON "stock_quants"("companyId", "locationId");

-- CreateIndex
CREATE UNIQUE INDEX "stock_reordering_rules_companyId_productId_locationId_key" ON "stock_reordering_rules"("companyId", "productId", "locationId");

-- CreateIndex
CREATE INDEX "purchase_vendor_pricelists_companyId_partnerId_productId_idx" ON "purchase_vendor_pricelists"("companyId", "partnerId", "productId");

-- CreateIndex
CREATE INDEX "purchase_requisitions_companyId_state_idx" ON "purchase_requisitions"("companyId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_requisitions_companyId_code_key" ON "purchase_requisitions"("companyId", "code");

-- CreateIndex
CREATE INDEX "purchase_orders_companyId_state_isArchived_idx" ON "purchase_orders"("companyId", "state", "isArchived");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_companyId_code_key" ON "purchase_orders"("companyId", "code");

-- CreateIndex
CREATE INDEX "purchase_order_lines_orderId_idx" ON "purchase_order_lines"("orderId");

-- CreateIndex
CREATE INDEX "mrp_workcenters_companyId_idx" ON "mrp_workcenters"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "mrp_workcenters_companyId_code_key" ON "mrp_workcenters"("companyId", "code");

-- CreateIndex
CREATE INDEX "mrp_boms_companyId_productId_isActive_idx" ON "mrp_boms"("companyId", "productId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "mrp_boms_companyId_code_key" ON "mrp_boms"("companyId", "code");

-- CreateIndex
CREATE INDEX "mrp_bom_lines_bomId_idx" ON "mrp_bom_lines"("bomId");

-- CreateIndex
CREATE INDEX "mrp_routing_operations_bomId_idx" ON "mrp_routing_operations"("bomId");

-- CreateIndex
CREATE INDEX "mrp_productions_companyId_state_idx" ON "mrp_productions"("companyId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "mrp_productions_companyId_code_key" ON "mrp_productions"("companyId", "code");

-- CreateIndex
CREATE INDEX "mrp_workorders_companyId_workcenterId_state_idx" ON "mrp_workorders"("companyId", "workcenterId", "state");

-- CreateIndex
CREATE INDEX "mrp_workorders_productionId_idx" ON "mrp_workorders"("productionId");

-- CreateIndex
CREATE INDEX "mrp_ecos_companyId_stage_idx" ON "mrp_ecos"("companyId", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "mrp_ecos_companyId_code_key" ON "mrp_ecos"("companyId", "code");

-- CreateIndex
CREATE INDEX "quality_points_companyId_triggerOperation_idx" ON "quality_points"("companyId", "triggerOperation");

-- CreateIndex
CREATE INDEX "quality_checks_companyId_state_idx" ON "quality_checks"("companyId", "state");

-- CreateIndex
CREATE INDEX "quality_checks_pickingId_idx" ON "quality_checks"("pickingId");

-- CreateIndex
CREATE INDEX "quality_checks_productionId_idx" ON "quality_checks"("productionId");

-- CreateIndex
CREATE UNIQUE INDEX "quality_checks_companyId_code_key" ON "quality_checks"("companyId", "code");

-- CreateIndex
CREATE INDEX "quality_alerts_companyId_stage_idx" ON "quality_alerts"("companyId", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "quality_alerts_companyId_code_key" ON "quality_alerts"("companyId", "code");

-- CreateIndex
CREATE INDEX "maintenance_equipments_companyId_idx" ON "maintenance_equipments"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_equipments_companyId_code_key" ON "maintenance_equipments"("companyId", "code");

-- CreateIndex
CREATE INDEX "maintenance_requests_companyId_stage_idx" ON "maintenance_requests"("companyId", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_requests_companyId_code_key" ON "maintenance_requests"("companyId", "code");

-- AddForeignKey
ALTER TABLE "stock_locations" ADD CONSTRAINT "stock_locations_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "stock_warehouses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_pickings" ADD CONSTRAINT "stock_pickings_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "stock_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_pickings" ADD CONSTRAINT "stock_pickings_locationDestId_fkey" FOREIGN KEY ("locationDestId") REFERENCES "stock_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_moves" ADD CONSTRAINT "stock_moves_pickingId_fkey" FOREIGN KEY ("pickingId") REFERENCES "stock_pickings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_moves" ADD CONSTRAINT "stock_moves_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "stock_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_moves" ADD CONSTRAINT "stock_moves_locationDestId_fkey" FOREIGN KEY ("locationDestId") REFERENCES "stock_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_moves" ADD CONSTRAINT "stock_moves_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "stock_lots"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_quants" ADD CONSTRAINT "stock_quants_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "stock_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_quants" ADD CONSTRAINT "stock_quants_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "stock_lots"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reordering_rules" ADD CONSTRAINT "stock_reordering_rules_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "stock_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_lines" ADD CONSTRAINT "purchase_order_lines_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mrp_bom_lines" ADD CONSTRAINT "mrp_bom_lines_bomId_fkey" FOREIGN KEY ("bomId") REFERENCES "mrp_boms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mrp_routing_operations" ADD CONSTRAINT "mrp_routing_operations_bomId_fkey" FOREIGN KEY ("bomId") REFERENCES "mrp_boms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mrp_routing_operations" ADD CONSTRAINT "mrp_routing_operations_workcenterId_fkey" FOREIGN KEY ("workcenterId") REFERENCES "mrp_workcenters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mrp_productions" ADD CONSTRAINT "mrp_productions_bomId_fkey" FOREIGN KEY ("bomId") REFERENCES "mrp_boms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mrp_workorders" ADD CONSTRAINT "mrp_workorders_productionId_fkey" FOREIGN KEY ("productionId") REFERENCES "mrp_productions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mrp_workorders" ADD CONSTRAINT "mrp_workorders_workcenterId_fkey" FOREIGN KEY ("workcenterId") REFERENCES "mrp_workcenters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mrp_ecos" ADD CONSTRAINT "mrp_ecos_bomId_fkey" FOREIGN KEY ("bomId") REFERENCES "mrp_boms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_pointId_fkey" FOREIGN KEY ("pointId") REFERENCES "quality_points"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_pickingId_fkey" FOREIGN KEY ("pickingId") REFERENCES "stock_pickings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_productionId_fkey" FOREIGN KEY ("productionId") REFERENCES "mrp_productions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quality_alerts" ADD CONSTRAINT "quality_alerts_checkId_fkey" FOREIGN KEY ("checkId") REFERENCES "quality_checks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_equipments" ADD CONSTRAINT "maintenance_equipments_workcenterId_fkey" FOREIGN KEY ("workcenterId") REFERENCES "mrp_workcenters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_requests" ADD CONSTRAINT "maintenance_requests_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "maintenance_equipments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
