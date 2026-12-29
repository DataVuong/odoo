import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CompleteWorkorderInput, MrpWorkorderDto } from '@erp/shared';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { InventoryService } from '../inventory/inventory.service';
import { ManufacturingService } from '../manufacturing/manufacturing.service';

@Injectable()
export class ShopFloorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly inventory: InventoryService,
    private readonly manufacturing: ManufacturingService,
  ) {}

  async listWorkorders(workcenterId?: string): Promise<MrpWorkorderDto[]> {
    const companyId = this.requireCompanyId();
    const [rows, products] = await Promise.all([
      this.prisma.mrpWorkorder.findMany({
        where: {
          companyId,
          ...(workcenterId ? { workcenterId } : {}),
          production: { state: { in: ['confirmed', 'in_progress', 'done'] } },
        },
        include: {
          workcenter: true,
          production: true,
        },
        orderBy: [{ state: 'asc' }, { sequence: 'asc' }],
      }),
      this.prisma.productTemplate.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);

    const prodMap = new Map(products.map((p) => [p.id, p.name]));
    return rows.map((w) => ({
      id: w.id,
      productionId: w.productionId,
      productionCode: w.production.code,
      productName: prodMap.get(w.production.productId),
      workcenterId: w.workcenterId,
      workcenterName: w.workcenter.name,
      name: w.name,
      sequence: w.sequence,
      state: w.state as MrpWorkorderDto['state'],
      durationExpectedMin: w.durationExpectedMin,
      durationActualMin: Math.round(w.durationActualMin * 100) / 100,
      qtyToProduce: w.production.qtyToProduce,
      qtyProduced: w.qtyProduced,
      qtyScrap: w.qtyScrap,
      instructions: w.instructions,
      startedAt: w.startedAt ? w.startedAt.toISOString() : null,
      completedAt: w.completedAt ? w.completedAt.toISOString() : null,
    }));
  }

  async startWorkorder(id: string): Promise<MrpWorkorderDto> {
    const companyId = this.requireCompanyId();
    const wo = await this.prisma.mrpWorkorder.findFirst({
      where: { id, companyId },
    });
    if (!wo) throw new NotFoundException(`Workorder ${id} not found`);
    if (wo.state === 'done') {
      throw new BadRequestException('Công đoạn này đã hoàn tất.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.mrpWorkorder.update({
        where: { id },
        data: { state: 'in_progress', startedAt: new Date() },
      });
      await tx.mrpProduction.updateMany({
        where: { id: wo.productionId, state: { in: ['draft', 'confirmed'] } },
        data: { state: 'in_progress' },
      });
    });

    const all = await this.listWorkorders();
    return all.find((w) => w.id === id)!;
  }

  async pauseWorkorder(id: string): Promise<MrpWorkorderDto> {
    const companyId = this.requireCompanyId();
    const wo = await this.prisma.mrpWorkorder.findFirst({
      where: { id, companyId },
    });
    if (!wo) throw new NotFoundException(`Workorder ${id} not found`);
    if (wo.state !== 'in_progress') {
      throw new BadRequestException('Chỉ có thể tạm dừng công đoạn đang chạy.');
    }

    const elapsedMin = wo.startedAt
      ? Math.max(0.1, (Date.now() - wo.startedAt.getTime()) / 60000)
      : 0;
    await this.prisma.mrpWorkorder.update({
      where: { id },
      data: {
        state: 'paused',
        durationActualMin: wo.durationActualMin + elapsedMin,
        startedAt: null,
      },
    });

    const all = await this.listWorkorders();
    return all.find((w) => w.id === id)!;
  }

  async completeWorkorder(
    id: string,
    input: CompleteWorkorderInput,
  ): Promise<{ workorder: MrpWorkorderDto; productionCompleted: boolean }> {
    const companyId = this.requireCompanyId();
    const wo = await this.prisma.mrpWorkorder.findFirst({
      where: { id, companyId },
      include: { production: true },
    });
    if (!wo) throw new NotFoundException(`Workorder ${id} not found`);
    if (wo.state === 'done') {
      throw new BadRequestException('Công đoạn này đã hoàn tất.');
    }

    const elapsedMin = wo.startedAt
      ? Math.max(0.5, (Date.now() - wo.startedAt.getTime()) / 60000)
      : Math.max(1, wo.durationExpectedMin);

    const { locations } =
      await this.inventory.ensureDefaultWarehouseAndLocations(companyId);

    await this.prisma.$transaction(async (tx) => {
      await tx.mrpWorkorder.update({
        where: { id },
        data: {
          state: 'done',
          durationActualMin: wo.durationActualMin + elapsedMin,
          qtyProduced: input.qtyProduced,
          qtyScrap: input.qtyScrap,
          startedAt: null,
          completedAt: new Date(),
        },
      });

      if (input.qtyScrap > 0) {
        await tx.stockMove.create({
          data: {
            companyId,
            productionId: wo.productionId,
            productId: wo.production.productId,
            description: `Phế phẩm (Scrap) từ công đoạn ${wo.name} (${wo.production.code})`,
            locationId: locations.production,
            locationDestId: locations.scrap,
            demandQty: input.qtyScrap,
            doneQty: input.qtyScrap,
            unitCost: 0,
            state: 'done',
          },
        });
      }
    });

    // Check if all workorders on parent MO are done -> auto-complete MO & update StockQuant
    const remaining = await this.prisma.mrpWorkorder.count({
      where: { productionId: wo.productionId, state: { not: 'done' } },
    });
    let productionCompleted = false;
    if (remaining === 0 && wo.production.state !== 'done') {
      await this.manufacturing.completeProduction(
        wo.productionId,
        input.qtyProduced > 0 ? input.qtyProduced : wo.production.qtyToProduce,
      );
      productionCompleted = true;
    }

    const all = await this.listWorkorders();
    return {
      workorder: all.find((w) => w.id === id)!,
      productionCompleted,
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
