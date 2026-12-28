import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateRentalOrderInput,
  RentalOrderDto,
  RentalOrderState,
  RentalPricingUnit,
  ReturnRentalOrderInput,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { ChatterService } from '../../core/chatter/chatter.service';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { SequenceService } from '../../core/sequences/sequence.service';

function computeDurationUnits(
  start: Date,
  end: Date,
  unit: RentalPricingUnit,
): number {
  const diffMs = Math.max(0, end.getTime() - start.getTime());
  if (unit === 'hour') return Math.max(1, Math.ceil(diffMs / 3600000));
  if (unit === 'week') return Math.max(1, Math.ceil(diffMs / (7 * 86400000)));
  return Math.max(1, Math.ceil(diffMs / 86400000));
}

@Injectable()
export class RentalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly sequences: SequenceService,
    private readonly chatter: ChatterService,
  ) {}

  async listOrders(filters: { state?: string; partnerId?: string }): Promise<
    RentalOrderDto[]
  > {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.rentalOrder.findMany({
      where: {
        companyId,
        isArchived: false,
        ...(filters.state ? { state: filters.state } : {}),
        ...(filters.partnerId ? { partnerId: filters.partnerId } : {}),
      },
      include: { lines: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.toDto(r));
  }

  async getSchedule(from?: string, to?: string) {
    const companyId = this.requireCompanyId();
    const lines = await this.prisma.rentalOrderLine.findMany({
      where: {
        order: {
          companyId,
          isArchived: false,
          state: { in: ['confirmed', 'picked_up', 'returned'] },
        },
        ...(from ? { endDate: { gte: new Date(from) } } : {}),
        ...(to ? { startDate: { lte: new Date(to) } } : {}),
      },
      include: {
        order: { select: { id: true, code: true, state: true, partnerId: true } },
      },
      orderBy: { startDate: 'asc' },
    });

    return lines.map((l) => ({
      lineId: l.id,
      orderId: l.order.id,
      orderCode: l.order.code,
      orderState: l.order.state,
      partnerId: l.order.partnerId,
      productId: l.productId,
      description: l.description,
      quantity: l.quantity,
      startDate: l.startDate.toISOString(),
      endDate: l.endDate.toISOString(),
    }));
  }

  async getOrderById(id: string): Promise<RentalOrderDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.rentalOrder.findFirst({
      where: { id, companyId, isArchived: false },
      include: { lines: true },
    });
    if (!row) throw new NotFoundException(`RentalOrder ${id} not found`);
    return this.toDto(row);
  }

  async cancelOrder(id: string): Promise<RentalOrderDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const existing = await this.prisma.rentalOrder.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) throw new NotFoundException(`RentalOrder ${id} not found`);
    if (existing.state === 'returned') {
      throw new BadRequestException('Cannot cancel a returned rental order');
    }
    const updated = await this.prisma.rentalOrder.update({
      where: { id },
      data: { state: 'cancelled', updatedBy: userId ?? null },
      include: { lines: true },
    });
    return this.toDto(updated);
  }

  async createOrder(input: CreateRentalOrderInput): Promise<RentalOrderDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    for (const line of input.lines) {
      if (new Date(line.endDate) <= new Date(line.startDate)) {
        throw new BadRequestException('endDate must be after startDate');
      }
    }

    await this.prisma.irSequence.upsert({
      where: { companyId_code: { companyId, code: 'rental.order' } },
      update: {},
      create: {
        companyId,
        code: 'rental.order',
        name: 'Rental Order',
        prefix: 'RNT/{year}/{seq:04d}',
        padding: 4,
      },
    });
    const code = await this.sequences.nextCode('rental.order', companyId);

    const computedLines = input.lines.map((line) => {
      const start = new Date(line.startDate);
      const end = new Date(line.endDate);
      const units = computeDurationUnits(start, end, line.pricingUnit);
      const subtotal = Math.round(units * line.unitPrice * line.quantity);
      return {
        productId: line.productId,
        description: line.description,
        quantity: line.quantity,
        startDate: start,
        endDate: end,
        pricingUnit: line.pricingUnit,
        unitPrice: line.unitPrice,
        lateFeePerDay: line.lateFeePerDay,
        subtotal,
      };
    });

    const amountTotal = computedLines.reduce((s, l) => s + l.subtotal, 0);

    const created = await this.prisma.rentalOrder.create({
      data: {
        companyId,
        code,
        partnerId: input.partnerId,
        state: 'draft',
        depositAmount: input.depositAmount,
        amountTotal,
        note: input.note ?? null,
        customFields: input.customFields as Prisma.InputJsonValue,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
        lines: { create: computedLines },
      },
      include: { lines: true },
    });

    return this.toDto(created);
  }

  async confirmOrder(id: string): Promise<RentalOrderDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const updated = await this.prisma.$transaction(async (tx) => {
      const order = await tx.rentalOrder.findFirst({
        where: { id, companyId, isArchived: false },
        include: { lines: true },
      });
      if (!order) throw new NotFoundException(`RentalOrder ${id} not found`);
      if (order.state !== 'draft') {
        throw new BadRequestException(
          `Cannot confirm rental order in state "${order.state}"`,
        );
      }

      // Check availability conflicts for every line inside transaction
      for (const line of order.lines) {
        const product = await tx.productTemplate.findFirst({
          where: { id: line.productId, companyId },
          select: { name: true, customFields: true },
        });

        const cf = (product?.customFields as Record<string, unknown>) ?? {};
        const maxStock =
          typeof cf.rentalStock === 'number' && cf.rentalStock > 0
            ? cf.rentalStock
            : 1;

        const overlapping = await tx.rentalOrderLine.findMany({
          where: {
            productId: line.productId,
            orderId: { not: order.id },
            order: {
              companyId,
              isArchived: false,
              state: { in: ['confirmed', 'picked_up'] },
            },
            startDate: { lt: line.endDate },
            endDate: { gt: line.startDate },
          },
          select: { quantity: true },
        });

        const bookedQty = overlapping.reduce((s, l) => s + l.quantity, 0);
        if (bookedQty + line.quantity > maxStock) {
          throw new ConflictException(
            `Schedule conflict for product "${product?.name ?? line.productId}": requested ${line.quantity}, already booked ${bookedQty} / capacity ${maxStock}`,
          );
        }
      }

      return tx.rentalOrder.update({
        where: { id },
        data: { state: 'confirmed', updatedBy: userId ?? null },
        include: { lines: true },
      });
    });

    if (userId) {
      await this.chatter.trackFieldChanges({
        companyId,
        authorId: userId,
        resModel: 'rental.order',
        resId: id,
        before: { state: 'draft' },
        after: { state: 'confirmed' },
        trackedFields: ['state'],
      });
    }

    return this.toDto(updated);
  }

  async pickupOrder(id: string): Promise<RentalOrderDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const existing = await this.prisma.rentalOrder.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) throw new NotFoundException(`RentalOrder ${id} not found`);
    if (existing.state !== 'confirmed') {
      throw new BadRequestException('Only confirmed rental orders can be picked up');
    }

    const updated = await this.prisma.rentalOrder.update({
      where: { id },
      data: {
        state: 'picked_up',
        pickedUpAt: new Date(),
        updatedBy: userId ?? null,
      },
      include: { lines: true },
    });

    if (userId) {
      await this.chatter.trackFieldChanges({
        companyId,
        authorId: userId,
        resModel: 'rental.order',
        resId: id,
        before: { state: existing.state },
        after: { state: updated.state },
        trackedFields: ['state'],
      });
    }

    return this.toDto(updated);
  }

  async returnOrder(
    id: string,
    input: ReturnRentalOrderInput,
  ): Promise<RentalOrderDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const actualReturn = input.actualReturnDate
      ? new Date(input.actualReturnDate)
      : new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.rentalOrder.findFirst({
        where: { id, companyId, isArchived: false },
        include: { lines: true },
      });
      if (!existing) throw new NotFoundException(`RentalOrder ${id} not found`);
      if (existing.state !== 'picked_up') {
        throw new BadRequestException('Only picked-up rental orders can be returned');
      }

      let totalLateFee = 0;
      for (const line of existing.lines) {
        let lineLateFee = 0;
        if (actualReturn.getTime() > line.endDate.getTime()) {
          const lateDays = Math.ceil(
            (actualReturn.getTime() - line.endDate.getTime()) / 86400000,
          );
          lineLateFee = Math.round(lateDays * line.lateFeePerDay * line.quantity);
        }
        totalLateFee += lineLateFee;

        await tx.rentalOrderLine.update({
          where: { id: line.id },
          data: {
            actualReturnDate: actualReturn,
            returnCondition: input.returnCondition,
            lateFeeAmount: lineLateFee,
          },
        });
      }

      return tx.rentalOrder.update({
        where: { id },
        data: {
          state: 'returned',
          returnedAt: actualReturn,
          lateFeeAmount: totalLateFee,
          updatedBy: userId ?? null,
        },
        include: { lines: true },
      });
    });

    if (userId) {
      await this.chatter.trackFieldChanges({
        companyId,
        authorId: userId,
        resModel: 'rental.order',
        resId: id,
        before: { state: 'picked_up', lateFeeAmount: 0 },
        after: { state: 'returned', lateFeeAmount: updated.lateFeeAmount },
        trackedFields: ['state', 'lateFeeAmount'],
      });
    }

    return this.toDto(updated);
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) {
      throw new NotFoundException('Active company context is required');
    }
    return companyId;
  }

  private toDto(row: {
    id: string;
    companyId: string;
    code: string;
    partnerId: string;
    state: string;
    depositAmount: number;
    amountTotal: number;
    lateFeeAmount: number;
    pickedUpAt: Date | null;
    returnedAt: Date | null;
    note: string | null;
    lines: Array<{
      id: string;
      productId: string;
      description: string;
      quantity: number;
      startDate: Date;
      endDate: Date;
      pricingUnit: string;
      unitPrice: number;
      lateFeePerDay: number;
      subtotal: number;
      lateFeeAmount: number;
      returnCondition: string | null;
      actualReturnDate: Date | null;
    }>;
    createdAt: Date;
    updatedAt: Date;
  }): RentalOrderDto {
    return {
      id: row.id,
      companyId: row.companyId,
      code: row.code,
      partnerId: row.partnerId,
      state: row.state as RentalOrderState,
      depositAmount: row.depositAmount,
      amountTotal: row.amountTotal,
      lateFeeAmount: row.lateFeeAmount,
      pickedUpAt: row.pickedUpAt ? row.pickedUpAt.toISOString() : null,
      returnedAt: row.returnedAt ? row.returnedAt.toISOString() : null,
      note: row.note,
      lines: row.lines.map((l) => ({
        id: l.id,
        productId: l.productId,
        description: l.description,
        quantity: l.quantity,
        startDate: l.startDate.toISOString(),
        endDate: l.endDate.toISOString(),
        pricingUnit: l.pricingUnit as RentalPricingUnit,
        unitPrice: l.unitPrice,
        lateFeePerDay: l.lateFeePerDay,
        subtotal: l.subtotal,
        lateFeeAmount: l.lateFeeAmount,
        returnCondition: l.returnCondition,
        actualReturnDate: l.actualReturnDate
          ? l.actualReturnDate.toISOString()
          : null,
      })),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
