import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  ClosePosSessionInput,
  CreatePosConfigInput,
  CreatePosOrderInput,
  OpenPosSessionInput,
  PosConfigDto,
  PosFloorDto,
  PosMode,
  PosOrderDto,
  PosPaymentMethodDto,
  PosPaymentMethodType,
  PosSessionDto,
  PosSessionState,
  TransferPosTableInput,
} from '@erp/shared';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { SequenceService } from '../../core/sequences/sequence.service';
import { PosKitchenGateway } from './pos-kitchen.gateway';

export interface PosOrderPaidEvent {
  orderId: string;
  companyId: string;
  sessionId: string;
  code: string;
  partnerId: string | null;
  amountTotal: number;
  lines: Array<{
    productId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }>;
}

@Injectable()
export class PosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly sequences: SequenceService,
    private readonly eventEmitter: EventEmitter2,
    private readonly kitchenGateway: PosKitchenGateway,
  ) {}

  async listConfigs(): Promise<PosConfigDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.posConfig.findMany({
      where: { companyId, isArchived: false },
      orderBy: { name: 'asc' },
    });
    return rows.map((c) => ({
      id: c.id,
      companyId: c.companyId,
      name: c.name,
      mode: c.mode as PosMode,
    }));
  }

  async createConfig(input: CreatePosConfigInput): Promise<PosConfigDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.posConfig.create({
      data: { companyId, name: input.name, mode: input.mode },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      mode: row.mode as PosMode,
    };
  }

  async listPaymentMethods(): Promise<PosPaymentMethodDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.posPaymentMethod.findMany({
      where: { companyId, isArchived: false },
      orderBy: { name: 'asc' },
    });
    return rows.map((m) => ({
      id: m.id,
      companyId: m.companyId,
      name: m.name,
      type: m.type as PosPaymentMethodType,
      isCash: m.isCash,
    }));
  }

  async listFloors(configId: string): Promise<PosFloorDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.posFloor.findMany({
      where: { companyId, configId, isArchived: false },
      include: {
        tables: {
          where: { isArchived: false },
          orderBy: { name: 'asc' },
        },
      },
      orderBy: { sequence: 'asc' },
    });
    return rows.map((f) => ({
      id: f.id,
      configId: f.configId,
      name: f.name,
      sequence: f.sequence,
      tables: f.tables.map((t) => ({
        id: t.id,
        floorId: t.floorId,
        name: t.name,
        seats: t.seats,
        status: t.status as 'available' | 'occupied',
        posX: t.posX,
        posY: t.posY,
      })),
    }));
  }

  async transferTable(input: TransferPosTableInput): Promise<{ ok: boolean }> {
    const companyId = this.requireCompanyId();
    await this.prisma.$transaction(async (tx) => {
      const [fromTable, toTable] = await Promise.all([
        tx.posTable.findFirst({ where: { id: input.fromTableId, companyId } }),
        tx.posTable.findFirst({ where: { id: input.toTableId, companyId } }),
      ]);
      if (!fromTable || !toTable) {
        throw new NotFoundException('Table not found');
      }
      await tx.posOrder.updateMany({
        where: {
          companyId,
          tableId: input.fromTableId,
          kitchenStatus: { in: ['pending', 'preparing', 'ready'] },
        },
        data: { tableId: input.toTableId },
      });
      await tx.posTable.update({
        where: { id: input.fromTableId },
        data: { status: 'available' },
      });
      await tx.posTable.update({
        where: { id: input.toTableId },
        data: { status: 'occupied' },
      });
    });
    return { ok: true };
  }

  async openSession(input: OpenPosSessionInput): Promise<PosSessionDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requireUserId();

    const config = await this.prisma.posConfig.findFirst({
      where: { id: input.configId, companyId, isArchived: false },
    });
    if (!config) {
      throw new NotFoundException(`POS Config ${input.configId} not found`);
    }

    const existingOpen = await this.prisma.posSession.findFirst({
      where: { companyId, configId: input.configId, state: 'open' },
    });
    if (existingOpen) {
      throw new ConflictException(
        `POS Config "${config.name}" already has an open session (${existingOpen.code})`,
      );
    }

    const code = await this.nextPosSequence('pos.session', 'POS/SES/{year}/{seq:04d}', companyId);

    const session = await this.prisma.posSession.create({
      data: {
        companyId,
        configId: input.configId,
        code,
        userId,
        state: 'open',
        openingCash: input.openingCash,
        expectedCash: input.openingCash,
        openingNote: input.openingNote ?? null,
        createdBy: userId,
        updatedBy: userId,
      },
    });

    return this.toSessionDto(session, 0, 0);
  }

  async listSessions(configId?: string): Promise<PosSessionDto[]> {
    const companyId = this.requireCompanyId();
    const sessions = await this.prisma.posSession.findMany({
      where: {
        companyId,
        ...(configId ? { configId } : {}),
      },
      include: {
        orders: {
          where: { state: 'paid' },
          select: { amountTotal: true },
        },
      },
      orderBy: { openedAt: 'desc' },
      take: 30,
    });
    return sessions.map((s) => {
      const totalSales = s.orders.reduce((sum, o) => sum + o.amountTotal, 0);
      return this.toSessionDto(s, totalSales, s.orders.length);
    });
  }

  async listOrders(filters: { sessionId?: string; kitchenOnly?: boolean }) {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.posOrder.findMany({
      where: {
        companyId,
        ...(filters.sessionId ? { sessionId: filters.sessionId } : {}),
        ...(filters.kitchenOnly
          ? { kitchenStatus: { in: ['pending', 'preparing', 'ready'] } }
          : {}),
      },
      include: {
        lines: true,
        table: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((r) => ({
      ...this.toOrderDto(r),
      tableName: r.table?.name ?? null,
      lines: r.lines.map((l) => ({
        id: l.id,
        productId: l.productId,
        name: l.name,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        total: l.total,
        note: l.note,
      })),
    }));
  }

  async getSessionById(id: string): Promise<PosSessionDto> {
    const companyId = this.requireCompanyId();
    const session = await this.prisma.posSession.findFirst({
      where: { id, companyId },
      include: {
        orders: {
          where: { state: 'paid' },
          include: {
            payments: { include: { paymentMethod: true } },
          },
        },
      },
    });
    if (!session) throw new NotFoundException(`POS Session ${id} not found`);

    const totalSales = session.orders.reduce((s, o) => s + o.amountTotal, 0);
    return this.toSessionDto(session, totalSales, session.orders.length);
  }

  async closeSession(
    id: string,
    input: ClosePosSessionInput,
  ): Promise<PosSessionDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requireUserId();

    return this.prisma.$transaction(async (tx) => {
      const session = await tx.posSession.findFirst({
        where: { id, companyId },
        include: {
          orders: {
            where: { state: 'paid' },
            include: {
              payments: { include: { paymentMethod: true } },
            },
          },
        },
      });
      if (!session) throw new NotFoundException(`POS Session ${id} not found`);
      if (session.state === 'closed') {
        throw new BadRequestException('POS Session is already closed');
      }

      let cashIn = 0;
      let cashChange = 0;
      let totalSales = 0;

      for (const order of session.orders) {
        totalSales += order.amountTotal;
        cashChange += order.amountReturn;
        for (const pay of order.payments) {
          if (pay.paymentMethod.isCash) {
            cashIn += pay.amount;
          }
        }
      }

      const expectedCash = session.openingCash + cashIn - cashChange;
      const cashDifference = input.closingCash - expectedCash;

      const updated = await tx.posSession.update({
        where: { id },
        data: {
          state: 'closed',
          expectedCash,
          closingCash: input.closingCash,
          cashDifference,
          closingNote: input.closingNote ?? null,
          closedAt: new Date(),
          updatedBy: userId,
        },
      });

      // Reset occupied tables on this config
      const floors = await tx.posFloor.findMany({
        where: { configId: session.configId },
        select: { id: true },
      });
      if (floors.length > 0) {
        await tx.posTable.updateMany({
          where: { floorId: { in: floors.map((f) => f.id) } },
          data: { status: 'available' },
        });
      }

      return this.toSessionDto(updated, totalSales, session.orders.length);
    });
  }

  async createOrder(input: CreatePosOrderInput): Promise<PosOrderDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requireUserId();

    // Idempotency check for offline IndexedDB sync
    if (input.clientOrderRef) {
      const existing = await this.prisma.posOrder.findFirst({
        where: { companyId, clientOrderRef: input.clientOrderRef },
      });
      if (existing) {
        return this.toOrderDto(existing);
      }
    }

    const code = await this.nextPosSequence('pos.order', 'POS/{year}/{seq:05d}', companyId);

    const { created, tableName, linesForEvents } = await this.prisma.$transaction(
      async (tx) => {
        const session = await tx.posSession.findFirst({
          where: { id: input.sessionId, companyId, state: 'open' },
        });
        if (!session) {
          throw new BadRequestException('POS Session is not open or not found');
        }

        let amountUntaxed = 0;
        let amountTax = 0;

        const productIds = Array.from(new Set(input.lines.map((line) => line.productId)));
        const products = await tx.productTemplate.findMany({
          where: { companyId, id: { in: productIds }, isArchived: false },
          select: { id: true, defaultTaxIds: true },
        });
        const taxIds = Array.from(new Set(products.flatMap((product) => product.defaultTaxIds)));
        const taxes = taxIds.length
          ? await tx.accountTax.findMany({
              where: { companyId, id: { in: taxIds }, type: 'sale', isArchived: false },
              select: { id: true, rate: true },
            })
          : [];
        const rateByTaxId = new Map(taxes.map((tax) => [tax.id, tax.rate]));
        const rateByProductId = new Map(
          products.map((product) => [
            product.id,
            product.defaultTaxIds.reduce((sum, taxId) => sum + (rateByTaxId.get(taxId) ?? 0), 0),
          ]),
        );

        const computedLines = input.lines.map((line) => {
          const taxRate = line.taxRate ?? rateByProductId.get(line.productId) ?? 0;
          const gross = line.quantity * line.unitPrice;
          const subtotal = Math.round(gross * (1 - line.discountPercent / 100));
          const taxAmount = Math.round((subtotal * taxRate) / 100);
          const total = subtotal + taxAmount;
          amountUntaxed += subtotal;
          amountTax += taxAmount;
          return {
            productId: line.productId,
            name: line.name,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            discountPercent: line.discountPercent,
            taxRate,
            subtotal,
            taxAmount,
            total,
            note: line.note ?? null,
          };
        });

        const amountTotal = amountUntaxed + amountTax;
        const amountPaid = input.payments.reduce((s, p) => s + p.amount, 0);

        if (amountPaid < amountTotal) {
          throw new BadRequestException(
            `Insufficient payment: paid ${amountPaid}, total ${amountTotal}`,
          );
        }

        const amountReturn = amountPaid - amountTotal;

        let resolvedTableName: string | null = null;
        if (input.tableId) {
          const tbl = await tx.posTable.findFirst({
            where: { id: input.tableId, companyId },
          });
          if (!tbl) throw new NotFoundException(`Table ${input.tableId} not found`);
          resolvedTableName = tbl.name;
          await tx.posTable.update({
            where: { id: tbl.id },
            data: { status: 'occupied' },
          });
        }

        const order = await tx.posOrder.create({
          data: {
            companyId,
            sessionId: input.sessionId,
            code,
            clientOrderRef: input.clientOrderRef ?? null,
            partnerId: input.partnerId ?? null,
            tableId: input.tableId ?? null,
            state: 'paid',
            amountUntaxed,
            amountTax,
            amountTotal,
            amountPaid,
            amountReturn,
            kitchenStatus: input.sendToKitchen ? 'pending' : 'none',
            note: input.note ?? null,
            createdBy: userId,
            updatedBy: userId,
            lines: { create: computedLines },
            payments: {
              create: input.payments.map((p) => ({
                companyId,
                paymentMethodId: p.paymentMethodId,
                amount: p.amount,
              })),
            },
          },
        });

        return {
          created: order,
          tableName: resolvedTableName,
          linesForEvents: computedLines,
        };
      },
    );

    const paidEvent: PosOrderPaidEvent = {
      orderId: created.id,
      companyId: created.companyId,
      sessionId: created.sessionId,
      code: created.code,
      partnerId: created.partnerId,
      amountTotal: created.amountTotal,
      lines: linesForEvents.map((l) => ({
        productId: l.productId,
        name: l.name,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        total: l.total,
      })),
    };
    this.eventEmitter.emit('pos.order.paid', paidEvent);

    if (input.sendToKitchen) {
      this.kitchenGateway.emitNewKitchenOrder({
        orderId: created.id,
        code: created.code,
        companyId: created.companyId,
        tableId: created.tableId,
        tableName,
        kitchenStatus: created.kitchenStatus,
        lines: linesForEvents.map((l) => ({
          name: l.name,
          quantity: l.quantity,
          note: l.note,
        })),
        createdAt: created.createdAt.toISOString(),
      });
    }

    return this.toOrderDto(created);
  }

  async updateKitchenStatus(
    orderId: string,
    kitchenStatus: 'pending' | 'preparing' | 'ready' | 'served',
  ): Promise<PosOrderDto> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.posOrder.findFirst({
      where: { id: orderId, companyId },
    });
    if (!existing) throw new NotFoundException(`POS Order ${orderId} not found`);

    const updated = await this.prisma.posOrder.update({
      where: { id: orderId },
      data: { kitchenStatus },
    });

    this.kitchenGateway.emitKitchenStatusUpdate({
      companyId,
      orderId,
      kitchenStatus,
    });

    return this.toOrderDto(updated);
  }

  private async nextPosSequence(
    code: string,
    prefix: string,
    companyId: string,
  ): Promise<string> {
    await this.prisma.irSequence.upsert({
      where: { companyId_code: { companyId, code } },
      update: {},
      create: {
        companyId,
        code,
        name: code,
        prefix,
        padding: 4,
      },
    });
    return this.sequences.nextCode(code, companyId);
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) {
      throw new NotFoundException('Active company context is required');
    }
    return companyId;
  }

  private requireUserId(): string {
    const userId = this.requestContext.getUserId();
    if (!userId) {
      throw new NotFoundException('Authenticated user context is required');
    }
    return userId;
  }

  private toSessionDto(
    row: {
      id: string;
      companyId: string;
      configId: string;
      code: string;
      userId: string;
      state: string;
      openingCash: number;
      expectedCash: number;
      closingCash: number | null;
      cashDifference: number | null;
      openedAt: Date;
      closedAt: Date | null;
    },
    totalSales: number,
    orderCount: number,
  ): PosSessionDto {
    return {
      id: row.id,
      companyId: row.companyId,
      configId: row.configId,
      code: row.code,
      userId: row.userId,
      state: row.state as PosSessionState,
      openingCash: row.openingCash,
      expectedCash: row.expectedCash,
      closingCash: row.closingCash,
      cashDifference: row.cashDifference,
      openedAt: row.openedAt.toISOString(),
      closedAt: row.closedAt ? row.closedAt.toISOString() : null,
      totalSales,
      orderCount,
    };
  }

  private toOrderDto(row: {
    id: string;
    companyId: string;
    sessionId: string;
    code: string;
    clientOrderRef: string | null;
    partnerId: string | null;
    tableId: string | null;
    state: string;
    amountUntaxed: number;
    amountTax: number;
    amountTotal: number;
    amountPaid: number;
    amountReturn: number;
    kitchenStatus: string;
    createdAt: Date;
  }): PosOrderDto {
    return {
      id: row.id,
      companyId: row.companyId,
      sessionId: row.sessionId,
      code: row.code,
      clientOrderRef: row.clientOrderRef,
      partnerId: row.partnerId,
      tableId: row.tableId,
      state: row.state as 'paid' | 'cancelled',
      amountUntaxed: row.amountUntaxed,
      amountTax: row.amountTax,
      amountTotal: row.amountTotal,
      amountPaid: row.amountPaid,
      amountReturn: row.amountReturn,
      kitchenStatus: row.kitchenStatus as PosOrderDto['kitchenStatus'],
      createdAt: row.createdAt.toISOString(),
    };
  }
}
