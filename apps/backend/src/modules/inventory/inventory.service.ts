import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type {
  CreateReorderingRuleInput,
  CreateStockLotInput,
  CreateStockPickingInput,
  CreateStockWarehouseInput,
  InventoryAdjustmentInput,
  ReorderingRuleDto,
  StockLocationDto,
  StockLocationUsage,
  StockLotDto,
  StockPickingDto,
  StockPickingState,
  StockPickingType,
  StockQuantDto,
  StockWarehouseDto,
  ValidateStockPickingInput,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { ChatterService } from '../../core/chatter/chatter.service';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { AccountingService } from '../accounting/accounting.service';
import type { PosOrderPaidEvent } from '../pos/pos.service';
import type { SalesOrderConfirmedEvent } from '../sales/sales.service';

@Injectable()
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly chatter: ChatterService,
    private readonly accounting: AccountingService,
  ) {}

  async ensureDefaultWarehouseAndLocations(companyId: string) {
    const wh = await this.prisma.stockWarehouse.upsert({
      where: { companyId_code: { companyId, code: 'WH' } },
      update: {},
      create: {
        companyId,
        code: 'WH',
        name: 'Kho Trung Tâm',
        valuation: 'avco',
      },
    });

    const defaults: Array<{
      code: string;
      name: string;
      usage: StockLocationUsage;
      warehouseId: string | null;
    }> = [
      { code: 'WH/STOCK', name: 'Kho Lưu Trữ Chính', usage: 'internal', warehouseId: wh.id },
      { code: 'PARTNERS/SUPPLIERS', name: 'Vị trí Nhà cung cấp', usage: 'supplier', warehouseId: null },
      { code: 'PARTNERS/CUSTOMERS', name: 'Vị trí Khách hàng', usage: 'customer', warehouseId: null },
      { code: 'VIRTUAL/PRODUCTION', name: 'Vị trí Sản xuất (MRP)', usage: 'production', warehouseId: null },
      { code: 'VIRTUAL/SCRAP', name: 'Vị trí Hao hụt / Phế phẩm', usage: 'scrap', warehouseId: null },
    ];

    const locs: Record<string, string> = {};
    for (const loc of defaults) {
      const row = await this.prisma.stockLocation.upsert({
        where: { companyId_code: { companyId, code: loc.code } },
        update: {},
        create: {
          companyId,
          warehouseId: loc.warehouseId,
          code: loc.code,
          name: loc.name,
          usage: loc.usage,
        },
      });
      locs[loc.usage] = row.id;
    }

    return { warehouse: wh, locations: locs };
  }

  // ==================== AUTOMATIC DOMAIN EVENT LISTENERS ====================

  @OnEvent('sales.order.confirmed')
  async handleSalesOrderConfirmed(event: SalesOrderConfirmedEvent) {
    try {
      const storableLines = event.lines.filter((l) => Boolean(l.productId));
      if (storableLines.length === 0) return;

      const products = await this.prisma.productTemplate.findMany({
        where: {
          id: { in: storableLines.map((l) => l.productId!) },
          productType: { in: ['storable', 'consumable'] },
        },
      });
      const prodMap = new Map(products.map((p) => [p.id, p]));
      const moves = storableLines
        .filter((l) => l.productId && prodMap.has(l.productId))
        .map((l) => ({
          productId: l.productId!,
          description: l.description,
          demandQty: l.quantity,
          unitCost: prodMap.get(l.productId!)?.standardCost ?? l.unitPrice,
        }));

      if (moves.length === 0) return;

      await this.createPickingInternal(event.companyId, null, {
        pickingType: 'OUT',
        partnerId: event.partnerId,
        origin: event.code,
        sourceModel: 'sale.order',
        sourceId: event.orderId,
        note: `Phiếu xuất kho tự động từ đơn bán ${event.code}`,
        moves,
      });
    } catch (err) {
      this.logger.warn(
        `Auto delivery order failed for SO ${event.code}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  @OnEvent('pos.order.paid')
  async handlePosOrderPaid(event: PosOrderPaidEvent) {
    try {
      if (event.lines.length === 0) return;
      const products = await this.prisma.productTemplate.findMany({
        where: {
          id: { in: event.lines.map((l) => l.productId) },
          productType: { in: ['storable', 'consumable'] },
        },
      });
      const prodMap = new Map(products.map((p) => [p.id, p]));
      const moves = event.lines
        .filter((l) => prodMap.has(l.productId))
        .map((l) => ({
          productId: l.productId,
          description: l.name,
          demandQty: l.quantity,
          doneQty: l.quantity,
          unitCost: prodMap.get(l.productId)?.standardCost ?? l.unitPrice,
        }));

      if (moves.length === 0) return;

      const picking = await this.createPickingInternal(event.companyId, null, {
        pickingType: 'OUT',
        partnerId: event.partnerId,
        origin: event.code,
        sourceModel: 'pos.order',
        sourceId: event.orderId,
        note: `Xuất kho tự động từ đơn POS ${event.code}`,
        moves,
      });

      // Immediately validate POS delivery (skip QC gate for instant retail checkout)
      await this.validatePickingInternal(event.companyId, null, picking.id, {}, true);
    } catch (err) {
      this.logger.warn(
        `Auto POS stock deduction failed for ${event.code}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // ==================== WAREHOUSES, LOCATIONS, LOTS ====================

  async listWarehouses(): Promise<StockWarehouseDto[]> {
    const companyId = this.requireCompanyId();
    await this.ensureDefaultWarehouseAndLocations(companyId);
    const rows = await this.prisma.stockWarehouse.findMany({
      where: { companyId, isArchived: false },
      orderBy: { code: 'asc' },
    });
    return rows.map((w) => ({
      id: w.id,
      companyId: w.companyId,
      code: w.code,
      name: w.name,
      address: w.address,
      valuation: w.valuation as 'fifo' | 'avco',
    }));
  }

  async createWarehouse(
    input: CreateStockWarehouseInput,
  ): Promise<StockWarehouseDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const wh = await this.prisma.stockWarehouse.create({
      data: {
        companyId,
        code: input.code.toUpperCase(),
        name: input.name,
        address: input.address ?? null,
        valuation: input.valuation,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      },
    });
    await this.prisma.stockLocation.create({
      data: {
        companyId,
        warehouseId: wh.id,
        code: `${wh.code}/STOCK`,
        name: `${wh.name} - Lưu trữ`,
        usage: 'internal',
        createdBy: userId ?? null,
      },
    });
    return {
      id: wh.id,
      companyId: wh.companyId,
      code: wh.code,
      name: wh.name,
      address: wh.address,
      valuation: wh.valuation as 'fifo' | 'avco',
    };
  }

  async listLocations(): Promise<StockLocationDto[]> {
    const companyId = this.requireCompanyId();
    await this.ensureDefaultWarehouseAndLocations(companyId);
    const rows = await this.prisma.stockLocation.findMany({
      where: { companyId, isArchived: false },
      orderBy: { code: 'asc' },
    });
    return rows.map((l) => ({
      id: l.id,
      companyId: l.companyId,
      warehouseId: l.warehouseId,
      code: l.code,
      name: l.name,
      usage: l.usage as StockLocationUsage,
    }));
  }

  async listLots(productId?: string): Promise<StockLotDto[]> {
    const companyId = this.requireCompanyId();
    const [lots, products] = await Promise.all([
      this.prisma.stockLot.findMany({
        where: {
          companyId,
          isArchived: false,
          ...(productId ? { productId } : {}),
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.productTemplate.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);
    const prodMap = new Map(products.map((p) => [p.id, p.name]));
    return lots.map((l) => ({
      id: l.id,
      companyId: l.companyId,
      productId: l.productId,
      productName: prodMap.get(l.productId),
      name: l.name,
      expiryDate: l.expiryDate ? l.expiryDate.toISOString() : null,
      note: l.note,
    }));
  }

  async createLot(input: CreateStockLotInput): Promise<StockLotDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const lot = await this.prisma.stockLot.upsert({
      where: {
        companyId_productId_name: {
          companyId,
          productId: input.productId,
          name: input.name,
        },
      },
      update: {
        expiryDate: input.expiryDate ? new Date(input.expiryDate) : undefined,
        note: input.note ?? undefined,
      },
      create: {
        companyId,
        productId: input.productId,
        name: input.name,
        expiryDate: input.expiryDate ? new Date(input.expiryDate) : null,
        note: input.note ?? null,
        createdBy: userId ?? null,
      },
    });
    return {
      id: lot.id,
      companyId: lot.companyId,
      productId: lot.productId,
      name: lot.name,
      expiryDate: lot.expiryDate ? lot.expiryDate.toISOString() : null,
      note: lot.note,
    };
  }

  // ==================== PICKINGS (IN / OUT / INT) ====================

  async listPickings(filters: {
    pickingType?: string;
    state?: string;
    sourceModel?: string;
    sourceId?: string;
  }): Promise<StockPickingDto[]> {
    const companyId = this.requireCompanyId();
    await this.ensureDefaultWarehouseAndLocations(companyId);
    const [rows, products] = await Promise.all([
      this.prisma.stockPicking.findMany({
        where: {
          companyId,
          isArchived: false,
          ...(filters.pickingType ? { pickingType: filters.pickingType } : {}),
          ...(filters.state ? { state: filters.state } : {}),
          ...(filters.sourceModel ? { sourceModel: filters.sourceModel } : {}),
          ...(filters.sourceId ? { sourceId: filters.sourceId } : {}),
        },
        include: {
          location: true,
          locationDest: true,
          moves: { include: { location: true, locationDest: true, lot: true } },
          qualityChecks: { where: { state: 'pending', isArchived: false } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.productTemplate.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);
    const prodMap = new Map(products.map((p) => [p.id, p.name]));
    return rows.map((r) => this.toPickingDto(r, prodMap));
  }

  async getPickingById(id: string): Promise<StockPickingDto> {
    const companyId = this.requireCompanyId();
    const [row, products] = await Promise.all([
      this.prisma.stockPicking.findFirst({
        where: { id, companyId, isArchived: false },
        include: {
          location: true,
          locationDest: true,
          moves: { include: { location: true, locationDest: true, lot: true } },
          qualityChecks: { where: { state: 'pending', isArchived: false } },
        },
      }),
      this.prisma.productTemplate.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);
    if (!row) throw new NotFoundException(`StockPicking ${id} not found`);
    const prodMap = new Map(products.map((p) => [p.id, p.name]));
    return this.toPickingDto(row, prodMap);
  }

  async createPicking(input: CreateStockPickingInput): Promise<StockPickingDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId() ?? null;
    return this.createPickingInternal(companyId, userId, input);
  }

  async createPickingInternal(
    companyId: string,
    userId: string | null,
    input: CreateStockPickingInput,
  ): Promise<StockPickingDto> {
    const { locations } = await this.ensureDefaultWarehouseAndLocations(companyId);

    const srcId =
      input.locationId ||
      (input.pickingType === 'IN' ? locations.supplier : locations.internal);
    const dstId =
      input.locationDestId ||
      (input.pickingType === 'OUT' ? locations.customer : locations.internal);

    const created = await this.prisma.$transaction(async (tx) => {
      const prefix = `WH/${input.pickingType}`;
      const count = await tx.stockPicking.count({
        where: { companyId, pickingType: input.pickingType },
      });
      let seq = count + 1;
      let code = '';
      while (true) {
        const candidate = `${prefix}/${String(seq).padStart(5, '0')}`;
        const exists = await tx.stockPicking.findUnique({
          where: { companyId_code: { companyId, code: candidate } },
          select: { id: true },
        });
        if (!exists) {
          code = candidate;
          break;
        }
        seq += 1;
      }

      const moveCreates: Array<{
        companyId: string;
        productId: string;
        description: string;
        locationId: string;
        locationDestId: string;
        lotId: string | null;
        demandQty: number;
        doneQty: number;
        unitCost: number;
        state: string;
      }> = [];

      for (const m of input.moves) {
        let lotId: string | null = null;
        if (m.lotName && m.lotName.trim()) {
          const lot = await tx.stockLot.upsert({
            where: {
              companyId_productId_name: {
                companyId,
                productId: m.productId,
                name: m.lotName.trim(),
              },
            },
            update: {},
            create: {
              companyId,
              productId: m.productId,
              name: m.lotName.trim(),
              expiryDate: m.lotExpiryDate ? new Date(m.lotExpiryDate) : null,
              createdBy: userId,
            },
          });
          lotId = lot.id;
        }
        moveCreates.push({
          companyId,
          productId: m.productId,
          description: m.description,
          locationId: srcId,
          locationDestId: dstId,
          lotId,
          demandQty: m.demandQty,
          doneQty: m.doneQty ?? m.demandQty,
          unitCost: m.unitCost ?? 0,
          state: 'draft',
        });
      }

      const picking = await tx.stockPicking.create({
        data: {
          companyId,
          code,
          pickingType: input.pickingType,
          state: 'ready',
          partnerId: input.partnerId ?? null,
          locationId: srcId,
          locationDestId: dstId,
          scheduledDate: input.scheduledDate
            ? new Date(input.scheduledDate)
            : new Date(),
          origin: input.origin ?? null,
          sourceModel: input.sourceModel ?? null,
          sourceId: input.sourceId ?? null,
          note: input.note ?? null,
          createdBy: userId,
          updatedBy: userId,
          moves: { create: moveCreates },
        },
        include: {
          location: true,
          locationDest: true,
          moves: { include: { location: true, locationDest: true, lot: true } },
          qualityChecks: true,
        },
      });

      // Auto-generate Quality Checks if active QualityPoints match this picking operation
      const triggerOp =
        input.pickingType === 'IN'
          ? 'picking_in'
          : input.pickingType === 'OUT'
            ? 'picking_out'
            : null;
      if (triggerOp) {
        const productIds = input.moves.map((m) => m.productId);
        const points = await tx.qualityPoint.findMany({
          where: {
            companyId,
            triggerOperation: triggerOp,
            isArchived: false,
            OR: [{ productId: null }, { productId: { in: productIds } }],
          },
        });
        let qcCount = await tx.qualityCheck.count({ where: { companyId } });
        for (const pt of points) {
          qcCount += 1;
          await tx.qualityCheck.create({
            data: {
              companyId,
              code: `QC/${new Date().getUTCFullYear()}/${String(qcCount).padStart(4, '0')}`,
              pointId: pt.id,
              pickingId: picking.id,
              productId: pt.productId ?? productIds[0] ?? null,
              checkType: pt.checkType,
              state: 'pending',
              createdBy: userId,
            },
          });
        }
      }

      return tx.stockPicking.findUniqueOrThrow({
        where: { id: picking.id },
        include: {
          location: true,
          locationDest: true,
          moves: { include: { location: true, locationDest: true, lot: true } },
          qualityChecks: { where: { state: 'pending', isArchived: false } },
        },
      });
    });

    const products = await this.prisma.productTemplate.findMany({
      where: { companyId },
      select: { id: true, name: true },
    });
    return this.toPickingDto(
      created,
      new Map(products.map((p) => [p.id, p.name])),
    );
  }

  async validatePicking(
    id: string,
    input: ValidateStockPickingInput = {},
  ): Promise<StockPickingDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId() ?? null;
    return this.validatePickingInternal(companyId, userId, id, input, false);
  }

  async validatePickingInternal(
    companyId: string,
    userId: string | null,
    id: string,
    input: ValidateStockPickingInput,
    skipQualityGate: boolean,
  ): Promise<StockPickingDto> {
    const validated = await this.prisma.$transaction(async (tx) => {
      const picking = await tx.stockPicking.findFirst({
        where: { id, companyId, isArchived: false },
        include: {
          location: true,
          locationDest: true,
          moves: true,
          qualityChecks: { where: { state: 'pending', isArchived: false } },
        },
      });
      if (!picking) throw new NotFoundException(`StockPicking ${id} not found`);
      if (picking.state === 'done') {
        throw new BadRequestException('Phiếu kho này đã hoàn tất trước đó.');
      }
      if (picking.state === 'cancel') {
        throw new BadRequestException('Không thể xác nhận phiếu kho đã hủy.');
      }

      // Quality Gate Enforcement
      if (!skipQualityGate && picking.qualityChecks.length > 0) {
        throw new BadRequestException(
          `Không thể hoàn tất phiếu kho ${picking.code}: còn ${picking.qualityChecks.length} phiếu Kiểm tra Chất lượng (Quality Check) chưa hoàn tất.`,
        );
      }

      const updateMap = new Map(
        (input.moveUpdates || []).map((u) => [u.moveId, u]),
      );

      let totalValuationAmount = 0;

      for (const mv of picking.moves) {
        const upd = updateMap.get(mv.id);
        const qty = upd ? upd.doneQty : mv.doneQty || mv.demandQty;
        let lotId = mv.lotId;

        if (upd?.lotName && upd.lotName.trim()) {
          const lot = await tx.stockLot.upsert({
            where: {
              companyId_productId_name: {
                companyId,
                productId: mv.productId,
                name: upd.lotName.trim(),
              },
            },
            update: {},
            create: {
              companyId,
              productId: mv.productId,
              name: upd.lotName.trim(),
              expiryDate: upd.lotExpiryDate ? new Date(upd.lotExpiryDate) : null,
              createdBy: userId,
            },
          });
          lotId = lot.id;
        }

        await tx.stockMove.update({
          where: { id: mv.id },
          data: { doneQty: qty, lotId, state: 'done' },
        });

        // Double-entry quant updates: decrement source, increment destination
        if (qty > 0) {
          if (picking.location.usage === 'internal') {
            await this.adjustQuantInTx(
              tx,
              companyId,
              mv.productId,
              mv.locationId,
              lotId,
              -qty,
              mv.unitCost,
            );
          }
          if (picking.locationDest.usage === 'internal') {
            await this.adjustQuantInTx(
              tx,
              companyId,
              mv.productId,
              mv.locationDestId,
              lotId,
              qty,
              mv.unitCost,
            );
          }
          totalValuationAmount += Math.round(qty * mv.unitCost);
        }

        // Sync receivedQty back to PurchaseOrderLine if originating from Purchase
        if (
          picking.sourceModel === 'purchase.order' &&
          picking.sourceId &&
          picking.pickingType === 'IN'
        ) {
          const poLine = await tx.purchaseOrderLine.findFirst({
            where: { orderId: picking.sourceId, productId: mv.productId },
          });
          if (poLine) {
            await tx.purchaseOrderLine.update({
              where: { id: poLine.id },
              data: { receivedQty: poLine.receivedQty + qty },
            });
          }
        }
      }

      // Post Inventory Valuation Move into Accounting (if value > 0 and IN/OUT)
      if (
        totalValuationAmount > 0 &&
        (picking.pickingType === 'IN' || picking.pickingType === 'OUT')
      ) {
        await this.postInventoryValuationMove(
          tx,
          companyId,
          userId,
          picking.code,
          picking.pickingType as 'IN' | 'OUT',
          totalValuationAmount,
        );
      }

      return tx.stockPicking.update({
        where: { id: picking.id },
        data: {
          state: 'done',
          doneDate: new Date(),
          updatedBy: userId,
        },
        include: {
          location: true,
          locationDest: true,
          moves: { include: { location: true, locationDest: true, lot: true } },
          qualityChecks: { where: { state: 'pending', isArchived: false } },
        },
      });
    });

    await this.chatter.logSystemNote({
      resModel: 'stock.picking',
      resId: validated.id,
      body: `Hoàn tất phiếu kho ${validated.code} (${validated.pickingType}) và cập nhật tồn kho thực tế.`,
      companyId,
      authorId: userId ?? undefined,
    });

    const products = await this.prisma.productTemplate.findMany({
      where: { companyId },
      select: { id: true, name: true },
    });
    return this.toPickingDto(
      validated,
      new Map(products.map((p) => [p.id, p.name])),
    );
  }

  async adjustQuantInTx(
    tx: Prisma.TransactionClient,
    companyId: string,
    productId: string,
    locationId: string,
    lotId: string | null,
    deltaQty: number,
    unitCost: number,
  ): Promise<void> {
    const existing = await tx.stockQuant.findFirst({
      where: {
        companyId,
        productId,
        locationId,
        lotId: lotId ?? null,
      },
    });

    if (existing) {
      const nextQty = existing.quantity + deltaQty;
      // Weighted Average Cost (AVCO) when receiving stock
      let nextCost = existing.unitCost;
      if (deltaQty > 0 && unitCost > 0 && nextQty > 0) {
        const oldVal = Math.max(0, existing.quantity) * existing.unitCost;
        nextCost = Math.round((oldVal + deltaQty * unitCost) / nextQty);
      }
      await tx.stockQuant.update({
        where: { id: existing.id },
        data: { quantity: nextQty, unitCost: nextCost },
      });
    } else {
      await tx.stockQuant.create({
        data: {
          companyId,
          productId,
          locationId,
          lotId: lotId ?? null,
          quantity: deltaQty,
          reservedQty: 0,
          unitCost: unitCost || 0,
        },
      });
    }
  }

  private async postInventoryValuationMove(
    tx: Prisma.TransactionClient,
    companyId: string,
    userId: string | null,
    pickingCode: string,
    direction: 'IN' | 'OUT',
    amount: number,
  ) {
    // Ensure account 156 (Hàng hóa / Tồn kho) exists
    const invAcc = await tx.accountAccount.upsert({
      where: { companyId_code: { companyId, code: '156' } },
      update: {},
      create: {
        companyId,
        code: '156',
        name: 'Hàng hóa tồn kho',
        accountType: 'asset',
        reconcile: false,
      },
    });
    const cogsAcc = await tx.accountAccount.findUnique({
      where: { companyId_code: { companyId, code: '632' } },
    });
    const interimAcc = await tx.accountAccount.findUnique({
      where: { companyId_code: { companyId, code: '331' } },
    });
    const journal = await tx.accountJournal.findFirst({
      where: { companyId, journalType: 'general' },
    });
    if (!journal || !cogsAcc || !interimAcc) return;

    const code = await this.accounting.nextMoveCode(tx, companyId, 'STJ');
    await tx.accountMove.create({
      data: {
        companyId,
        code,
        moveType: 'entry',
        state: 'posted',
        paymentState: 'paid',
        journalId: journal.id,
        invoiceDate: new Date(),
        ref: `Định giá kho ${pickingCode}`,
        amountUntaxed: amount,
        amountTax: 0,
        amountTotal: amount,
        amountResidual: 0,
        createdBy: userId,
        lines: {
          create:
            direction === 'IN'
              ? [
                  {
                    accountId: invAcc.id,
                    name: `Nhập kho định giá ${pickingCode}`,
                    debit: amount,
                    credit: 0,
                  },
                  {
                    accountId: interimAcc.id,
                    name: `Đối ứng nhập kho ${pickingCode}`,
                    debit: 0,
                    credit: amount,
                  },
                ]
              : [
                  {
                    accountId: cogsAcc.id,
                    name: `Ghi nhận giá vốn xuất kho ${pickingCode}`,
                    debit: amount,
                    credit: 0,
                  },
                  {
                    accountId: invAcc.id,
                    name: `Giảm tồn kho ${pickingCode}`,
                    debit: 0,
                    credit: amount,
                  },
                ],
        },
      },
    });
  }

  // ==================== QUANTS, ADJUSTMENTS, REORDERING ====================

  async listQuants(filters: {
    productId?: string;
    locationId?: string;
  }): Promise<StockQuantDto[]> {
    const companyId = this.requireCompanyId();
    await this.ensureDefaultWarehouseAndLocations(companyId);
    const [rows, products] = await Promise.all([
      this.prisma.stockQuant.findMany({
        where: {
          companyId,
          ...(filters.productId ? { productId: filters.productId } : {}),
          ...(filters.locationId ? { locationId: filters.locationId } : {}),
        },
        include: { location: true, lot: true },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.productTemplate.findMany({
        where: { companyId },
        select: { id: true, name: true, sku: true, standardCost: true },
      }),
    ]);
    const prodMap = new Map(products.map((p) => [p.id, p]));

    return rows.map((q) => {
      const prod = prodMap.get(q.productId);
      const cost = q.unitCost || prod?.standardCost || 0;
      return {
        id: q.id,
        companyId: q.companyId,
        productId: q.productId,
        productName: prod?.name,
        productSku: prod?.sku,
        locationId: q.locationId,
        locationCode: q.location.code,
        locationName: q.location.name,
        locationUsage: q.location.usage,
        lotId: q.lotId,
        lotName: q.lot?.name ?? null,
        lotExpiryDate: q.lot?.expiryDate
          ? q.lot.expiryDate.toISOString()
          : null,
        quantity: q.quantity,
        reservedQty: q.reservedQty,
        availableQty: q.quantity - q.reservedQty,
        unitCost: cost,
        totalValue: Math.round(q.quantity * cost),
      };
    });
  }

  async createInventoryAdjustment(
    input: InventoryAdjustmentInput,
  ): Promise<StockQuantDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId() ?? null;
    const { locations } = await this.ensureDefaultWarehouseAndLocations(companyId);

    const product = await this.prisma.productTemplate.findFirst({
      where: { id: input.productId, companyId },
    });
    if (!product) {
      throw new NotFoundException(`Product ${input.productId} not found`);
    }

    await this.prisma.$transaction(async (tx) => {
      let lotId: string | null = null;
      if (input.lotName && input.lotName.trim()) {
        const lot = await tx.stockLot.upsert({
          where: {
            companyId_productId_name: {
              companyId,
              productId: input.productId,
              name: input.lotName.trim(),
            },
          },
          update: {},
          create: {
            companyId,
            productId: input.productId,
            name: input.lotName.trim(),
            createdBy: userId,
          },
        });
        lotId = lot.id;
      }

      const existing = await tx.stockQuant.findFirst({
        where: {
          companyId,
          productId: input.productId,
          locationId: input.locationId,
          lotId,
        },
      });
      const currentQty = existing?.quantity ?? 0;
      const delta = input.countedQty - currentQty;

      await tx.stockMove.create({
        data: {
          companyId,
          productId: input.productId,
          description:
            input.note || `Kiểm kê điều chỉnh (${currentQty} → ${input.countedQty})`,
          locationId: delta >= 0 ? locations.scrap : input.locationId,
          locationDestId: delta >= 0 ? input.locationId : locations.scrap,
          lotId,
          demandQty: Math.abs(delta),
          doneQty: Math.abs(delta),
          unitCost: product.standardCost,
          state: 'done',
        },
      });

      await this.adjustQuantInTx(
        tx,
        companyId,
        input.productId,
        input.locationId,
        lotId,
        delta,
        product.standardCost,
      );
    });

    const quants = await this.listQuants({
      productId: input.productId,
      locationId: input.locationId,
    });
    return quants[0];
  }

  async listReorderingRules(): Promise<ReorderingRuleDto[]> {
    const companyId = this.requireCompanyId();
    const [rules, quants, products] = await Promise.all([
      this.prisma.reorderingRule.findMany({
        where: { companyId, isArchived: false },
        include: { location: true },
      }),
      this.prisma.stockQuant.findMany({ where: { companyId } }),
      this.prisma.productTemplate.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);

    const prodMap = new Map(products.map((p) => [p.id, p.name]));
    return rules.map((r) => {
      const currentQty = quants
        .filter((q) => q.productId === r.productId && q.locationId === r.locationId)
        .reduce((s, q) => s + q.quantity, 0);
      const needsReorder = currentQty < r.minQty;
      const rawNeeded = needsReorder ? Math.max(0, r.maxQty - currentQty) : 0;
      const suggestedOrderQty =
        rawNeeded > 0
          ? Math.ceil(rawNeeded / r.qtyMultiple) * r.qtyMultiple
          : 0;
      return {
        id: r.id,
        productId: r.productId,
        productName: prodMap.get(r.productId),
        locationId: r.locationId,
        locationName: r.location.name,
        minQty: r.minQty,
        maxQty: r.maxQty,
        qtyMultiple: r.qtyMultiple,
        currentQty,
        needsReorder,
        suggestedOrderQty,
      };
    });
  }

  async createReorderingRule(
    input: CreateReorderingRuleInput,
  ): Promise<ReorderingRuleDto> {
    const companyId = this.requireCompanyId();
    await this.prisma.reorderingRule.upsert({
      where: {
        companyId_productId_locationId: {
          companyId,
          productId: input.productId,
          locationId: input.locationId,
        },
      },
      update: {
        minQty: input.minQty,
        maxQty: input.maxQty,
        qtyMultiple: input.qtyMultiple,
        isArchived: false,
      },
      create: {
        companyId,
        productId: input.productId,
        locationId: input.locationId,
        minQty: input.minQty,
        maxQty: input.maxQty,
        qtyMultiple: input.qtyMultiple,
      },
    });
    const all = await this.listReorderingRules();
    return all.find(
      (r) => r.productId === input.productId && r.locationId === input.locationId,
    )!;
  }

  private toPickingDto(
    p: Prisma.StockPickingGetPayload<{
      include: {
        location: true;
        locationDest: true;
        moves: { include: { location: true; locationDest: true; lot: true } };
        qualityChecks: true;
      };
    }>,
    prodMap: Map<string, string>,
  ): StockPickingDto {
    return {
      id: p.id,
      companyId: p.companyId,
      code: p.code,
      pickingType: p.pickingType as StockPickingType,
      state: p.state as StockPickingState,
      partnerId: p.partnerId,
      locationId: p.locationId,
      locationName: p.location.name,
      locationDestId: p.locationDestId,
      locationDestName: p.locationDest.name,
      scheduledDate: p.scheduledDate.toISOString(),
      doneDate: p.doneDate ? p.doneDate.toISOString() : null,
      origin: p.origin,
      sourceModel: p.sourceModel,
      sourceId: p.sourceId,
      note: p.note,
      pendingQualityChecks: p.qualityChecks.length,
      moves: p.moves.map((m) => ({
        id: m.id,
        productId: m.productId,
        productName: prodMap.get(m.productId),
        description: m.description,
        locationId: m.locationId,
        locationName: m.location.name,
        locationDestId: m.locationDestId,
        locationDestName: m.locationDest.name,
        lotId: m.lotId,
        lotName: m.lot?.name ?? null,
        demandQty: m.demandQty,
        doneQty: m.doneQty,
        unitCost: m.unitCost,
        state: m.state,
      })),
      createdAt: p.createdAt.toISOString(),
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
