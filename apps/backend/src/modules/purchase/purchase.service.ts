import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AccountMoveDto,
  CreatePurchaseOrderInput,
  CreatePurchaseRequisitionInput,
  CreateVendorPricelistInput,
  PurchaseOrderDto,
  PurchaseOrderState,
  PurchaseRequisitionDto,
  StockPickingDto,
  ThreeWayMatchDto,
  ThreeWayMatchLineDto,
  VendorPricelistDto,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { ChatterService } from '../../core/chatter/chatter.service';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { InventoryService } from '../inventory/inventory.service';
import { InvoicingService } from '../invoicing/invoicing.service';

@Injectable()
export class PurchaseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly chatter: ChatterService,
    private readonly inventory: InventoryService,
    private readonly invoicing: InvoicingService,
  ) {}

  async listOrders(filters: {
    state?: string;
    partnerId?: string;
  }): Promise<PurchaseOrderDto[]> {
    const companyId = this.requireCompanyId();
    const [rows, pickings, bills] = await Promise.all([
      this.prisma.purchaseOrder.findMany({
        where: {
          companyId,
          isArchived: false,
          ...(filters.state ? { state: filters.state } : {}),
          ...(filters.partnerId ? { partnerId: filters.partnerId } : {}),
        },
        include: { lines: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.stockPicking.groupBy({
        by: ['sourceId'],
        where: {
          companyId,
          sourceModel: 'purchase.order',
          isArchived: false,
        },
        _count: { id: true },
      }),
      this.prisma.accountMove.groupBy({
        by: ['sourceId'],
        where: {
          companyId,
          sourceModel: 'purchase.order',
          isArchived: false,
        },
        _count: { id: true },
      }),
    ]);

    const pickCount = new Map(pickings.map((p) => [p.sourceId, p._count.id]));
    const billCount = new Map(bills.map((b) => [b.sourceId, b._count.id]));

    return rows.map((r) =>
      this.toOrderDto(r, pickCount.get(r.id) ?? 0, billCount.get(r.id) ?? 0),
    );
  }

  async getOrderById(id: string): Promise<PurchaseOrderDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.purchaseOrder.findFirst({
      where: { id, companyId, isArchived: false },
      include: { lines: true },
    });
    if (!row) throw new NotFoundException(`PurchaseOrder ${id} not found`);

    const [pCount, bCount] = await Promise.all([
      this.prisma.stockPicking.count({
        where: {
          companyId,
          sourceModel: 'purchase.order',
          sourceId: id,
          isArchived: false,
        },
      }),
      this.prisma.accountMove.count({
        where: {
          companyId,
          sourceModel: 'purchase.order',
          sourceId: id,
          isArchived: false,
        },
      }),
    ]);

    return this.toOrderDto(row, pCount, bCount);
  }

  async createOrder(
    input: CreatePurchaseOrderInput,
  ): Promise<PurchaseOrderDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    let amountUntaxed = 0;
    let amountTax = 0;
    const computedLines = input.lines.map((l) => {
      const subtotal = Math.round(l.quantity * l.unitPrice);
      const taxAmount = Math.round((subtotal * l.taxRate) / 100);
      amountUntaxed += subtotal;
      amountTax += taxAmount;
      return {
        productId: l.productId,
        description: l.description,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        taxRate: l.taxRate,
        subtotal,
        taxAmount,
        total: subtotal + taxAmount,
      };
    });

    const count = await this.prisma.purchaseOrder.count({
      where: { companyId },
    });
    const code = `PO/${new Date().getUTCFullYear()}/${String(count + 1).padStart(4, '0')}`;

    const created = await this.prisma.purchaseOrder.create({
      data: {
        companyId,
        code,
        partnerId: input.partnerId,
        requisitionId: input.requisitionId ?? null,
        state: 'rfq',
        expectedDate: input.expectedDate ? new Date(input.expectedDate) : null,
        amountUntaxed,
        amountTax,
        amountTotal: amountUntaxed + amountTax,
        note: input.note ?? null,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
        lines: { create: computedLines },
      },
      include: { lines: true },
    });

    await this.chatter.logSystemNote({
      resModel: 'purchase.order',
      resId: created.id,
      body: `Tạo Yêu cầu báo giá (RFQ) ${created.code}.`,
    });

    return this.toOrderDto(created, 0, 0);
  }

  async sendRfq(id: string): Promise<PurchaseOrderDto> {
    const companyId = this.requireCompanyId();
    const po = await this.prisma.purchaseOrder.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!po) throw new NotFoundException(`PurchaseOrder ${id} not found`);
    if (po.state !== 'rfq') {
      throw new BadRequestException('Chỉ có thể gửi RFQ ở trạng thái Nháp.');
    }
    await this.prisma.purchaseOrder.update({
      where: { id },
      data: { state: 'sent' },
    });
    return this.getOrderById(id);
  }

  async confirmOrder(
    id: string,
  ): Promise<{ order: PurchaseOrderDto; picking: StockPickingDto }> {
    const companyId = this.requireCompanyId();
    const po = await this.prisma.purchaseOrder.findFirst({
      where: { id, companyId, isArchived: false },
      include: { lines: true },
    });
    if (!po) throw new NotFoundException(`PurchaseOrder ${id} not found`);
    if (po.state !== 'rfq' && po.state !== 'sent') {
      throw new BadRequestException(
        `Không thể xác nhận PO đang ở trạng thái ${po.state}.`,
      );
    }

    await this.prisma.purchaseOrder.update({
      where: { id },
      data: { state: 'purchase' },
    });

    // Automatically generate Incoming Receipt StockPicking in Inventory
    const picking = await this.inventory.createPicking({
      pickingType: 'IN',
      partnerId: po.partnerId,
      origin: po.code,
      sourceModel: 'purchase.order',
      sourceId: po.id,
      note: `Phiếu nhập kho tự động từ Đơn mua hàng ${po.code}`,
      moves: po.lines.map((l) => ({
        productId: l.productId,
        description: l.description,
        demandQty: l.quantity,
        unitCost: l.unitPrice,
      })),
    });

    await this.chatter.logSystemNote({
      resModel: 'purchase.order',
      resId: id,
      body: `Đã xác nhận Đơn mua hàng ${po.code} và tự động sinh Phiếu nhập kho ${picking.code}.`,
    });

    const order = await this.getOrderById(id);
    return { order, picking };
  }

  async createVendorBill(id: string): Promise<AccountMoveDto> {
    const companyId = this.requireCompanyId();
    const po = await this.prisma.purchaseOrder.findFirst({
      where: { id, companyId, isArchived: false },
      include: { lines: true },
    });
    if (!po) throw new NotFoundException(`PurchaseOrder ${id} not found`);
    if (po.state !== 'purchase' && po.state !== 'done') {
      throw new BadRequestException(
        'Cần xác nhận Đơn mua hàng trước khi tạo Hóa đơn mua.',
      );
    }

    const bill = await this.invoicing.createInvoice({
      moveType: 'in_invoice',
      partnerId: po.partnerId,
      ref: po.code,
      sourceModel: 'purchase.order',
      sourceId: po.id,
      note: `Hóa đơn nhà cung cấp từ PO ${po.code}`,
      lines: po.lines.map((l) => ({
        productId: l.productId,
        name: l.description,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        taxRate: l.taxRate,
      })),
      customFields: {},
    });

    // Update billedQty on PO lines
    for (const l of po.lines) {
      await this.prisma.purchaseOrderLine.update({
        where: { id: l.id },
        data: { billedQty: l.billedQty + l.quantity },
      });
    }

    await this.chatter.logSystemNote({
      resModel: 'purchase.order',
      resId: id,
      body: `Đã tạo Hóa đơn mua hàng ${bill.code} từ ${po.code}.`,
    });

    return bill;
  }

  async markDone(id: string): Promise<PurchaseOrderDto> {
    const companyId = this.requireCompanyId();
    await this.prisma.purchaseOrder.updateMany({
      where: { id, companyId },
      data: { state: 'done' },
    });
    return this.getOrderById(id);
  }

  async cancelOrder(id: string): Promise<PurchaseOrderDto> {
    const companyId = this.requireCompanyId();
    await this.prisma.purchaseOrder.updateMany({
      where: { id, companyId, state: { in: ['rfq', 'sent', 'purchase'] } },
      data: { state: 'cancel' },
    });
    return this.getOrderById(id);
  }

  // 3-Way Matching: PO vs Validated StockPicking (IN) vs Vendor Bills (in_invoice)
  async getThreeWayMatch(id: string): Promise<ThreeWayMatchDto> {
    const companyId = this.requireCompanyId();
    const po = await this.prisma.purchaseOrder.findFirst({
      where: { id, companyId, isArchived: false },
      include: { lines: true },
    });
    if (!po) throw new NotFoundException(`PurchaseOrder ${id} not found`);

    const [donePickings, bills] = await Promise.all([
      this.prisma.stockPicking.findMany({
        where: {
          companyId,
          sourceModel: 'purchase.order',
          sourceId: po.id,
          state: 'done',
          isArchived: false,
        },
        include: { moves: true },
      }),
      this.prisma.accountMove.findMany({
        where: {
          companyId,
          sourceModel: 'purchase.order',
          sourceId: po.id,
          moveType: 'in_invoice',
          state: { in: ['draft', 'posted'] },
          isArchived: false,
        },
        include: { lines: true },
      }),
    ]);

    const receivedByProduct = new Map<string, number>();
    for (const pick of donePickings) {
      for (const mv of pick.moves) {
        receivedByProduct.set(
          mv.productId,
          (receivedByProduct.get(mv.productId) ?? 0) + mv.doneQty,
        );
      }
    }

    const billedByProduct = new Map<string, number>();
    for (const bill of bills) {
      for (const ln of bill.lines) {
        if (!ln.productId) continue;
        billedByProduct.set(
          ln.productId,
          (billedByProduct.get(ln.productId) ?? 0) + ln.quantity,
        );
      }
    }

    const matchLines: ThreeWayMatchLineDto[] = po.lines.map((l) => {
      const receivedQty = receivedByProduct.get(l.productId) ?? l.receivedQty;
      const billedQty = billedByProduct.get(l.productId) ?? l.billedQty;
      let status: ThreeWayMatchLineDto['status'] = 'matched';
      if (billedQty > receivedQty + 0.001) {
        status = 'over_billed';
      } else if (receivedQty < l.quantity - 0.001) {
        status = 'waiting_receipt';
      } else if (billedQty < receivedQty - 0.001) {
        status = 'waiting_bill';
      }
      return {
        lineId: l.id,
        productId: l.productId,
        description: l.description,
        orderedQty: l.quantity,
        receivedQty,
        billedQty,
        status,
      };
    });

    const overallStatus: ThreeWayMatchDto['overallStatus'] = matchLines.some(
      (l) => l.status === 'over_billed',
    )
      ? 'discrepancy'
      : matchLines.every((l) => l.status === 'matched')
        ? 'matched'
        : 'partial';

    return {
      orderId: po.id,
      orderCode: po.code,
      overallStatus,
      lines: matchLines,
    };
  }

  // Vendor Pricelists & Purchase Requisitions
  async listVendorPricelists(): Promise<VendorPricelistDto[]> {
    const companyId = this.requireCompanyId();
    const [rows, partners, products] = await Promise.all([
      this.prisma.vendorPricelist.findMany({
        where: { companyId, isArchived: false },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.resPartner.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
      this.prisma.productTemplate.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);
    const pMap = new Map(partners.map((p) => [p.id, p.name]));
    const prodMap = new Map(products.map((p) => [p.id, p.name]));
    return rows.map((r) => ({
      id: r.id,
      partnerId: r.partnerId,
      partnerName: pMap.get(r.partnerId),
      productId: r.productId,
      productName: prodMap.get(r.productId),
      minQty: r.minQty,
      price: r.price,
      leadTimeDays: r.leadTimeDays,
      currency: r.currency,
    }));
  }

  async createVendorPricelist(
    input: CreateVendorPricelistInput,
  ): Promise<VendorPricelistDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const row = await this.prisma.vendorPricelist.create({
      data: {
        companyId,
        partnerId: input.partnerId,
        productId: input.productId,
        minQty: input.minQty,
        price: input.price,
        leadTimeDays: input.leadTimeDays,
        currency: input.currency,
        createdBy: userId ?? null,
      },
    });
    return {
      id: row.id,
      partnerId: row.partnerId,
      productId: row.productId,
      minQty: row.minQty,
      price: row.price,
      leadTimeDays: row.leadTimeDays,
      currency: row.currency,
    };
  }

  async listRequisitions(): Promise<PurchaseRequisitionDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.purchaseRequisition.findMany({
      where: { companyId, isArchived: false },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      requisitionType: r.requisitionType as 'blanket' | 'tender',
      state: r.state,
      partnerId: r.partnerId,
      dateEnd: r.dateEnd ? r.dateEnd.toISOString() : null,
      note: r.note,
      lines: (r.lines as unknown as PurchaseRequisitionDto['lines']) || [],
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async createRequisition(
    input: CreatePurchaseRequisitionInput,
  ): Promise<PurchaseRequisitionDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const count = await this.prisma.purchaseRequisition.count({
      where: { companyId },
    });
    const code = `REQ/${new Date().getUTCFullYear()}/${String(count + 1).padStart(4, '0')}`;

    const row = await this.prisma.purchaseRequisition.create({
      data: {
        companyId,
        code,
        name: input.name,
        requisitionType: input.requisitionType,
        state: 'ongoing',
        partnerId: input.partnerId ?? null,
        dateEnd: input.dateEnd ? new Date(input.dateEnd) : null,
        note: input.note ?? null,
        lines: input.lines as unknown as Prisma.InputJsonValue,
        createdBy: userId ?? null,
      },
    });

    return {
      id: row.id,
      code: row.code,
      name: row.name,
      requisitionType: row.requisitionType as 'blanket' | 'tender',
      state: row.state,
      partnerId: row.partnerId,
      dateEnd: row.dateEnd ? row.dateEnd.toISOString() : null,
      note: row.note,
      lines: (row.lines as unknown as PurchaseRequisitionDto['lines']) || [],
      createdAt: row.createdAt.toISOString(),
    };
  }

  private toOrderDto(
    po: Prisma.PurchaseOrderGetPayload<{ include: { lines: true } }>,
    pickingCount: number,
    billCount: number,
  ): PurchaseOrderDto {
    return {
      id: po.id,
      companyId: po.companyId,
      code: po.code,
      partnerId: po.partnerId,
      requisitionId: po.requisitionId,
      state: po.state as PurchaseOrderState,
      orderDate: po.orderDate.toISOString(),
      expectedDate: po.expectedDate ? po.expectedDate.toISOString() : null,
      amountUntaxed: po.amountUntaxed,
      amountTax: po.amountTax,
      amountTotal: po.amountTotal,
      note: po.note,
      pickingCount,
      billCount,
      lines: po.lines.map((l) => ({
        id: l.id,
        productId: l.productId,
        description: l.description,
        quantity: l.quantity,
        receivedQty: l.receivedQty,
        billedQty: l.billedQty,
        unitPrice: l.unitPrice,
        taxRate: l.taxRate,
        subtotal: l.subtotal,
        taxAmount: l.taxAmount,
        total: l.total,
      })),
      createdAt: po.createdAt.toISOString(),
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
