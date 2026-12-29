import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateBomInput,
  CreateProductionInput,
  CreateWorkcenterInput,
  MrpBomDto,
  MrpProductionDto,
  MrpWorkcenterDto,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { ChatterService } from '../../core/chatter/chatter.service';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { InventoryService } from '../inventory/inventory.service';

@Injectable()
export class ManufacturingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly chatter: ChatterService,
    private readonly inventory: InventoryService,
  ) {}

  async listWorkcenters(): Promise<MrpWorkcenterDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.mrpWorkcenter.findMany({
      where: { companyId, isArchived: false },
      orderBy: { code: 'asc' },
    });
    return rows.map((w) => ({
      id: w.id,
      code: w.code,
      name: w.name,
      capacity: w.capacity,
      costPerHour: w.costPerHour,
      efficiency: w.efficiency,
    }));
  }

  async createWorkcenter(
    input: CreateWorkcenterInput,
  ): Promise<MrpWorkcenterDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const code = input.code.toUpperCase();
    const exists = await this.prisma.mrpWorkcenter.findUnique({
      where: { companyId_code: { companyId, code } },
    });
    if (exists) {
      throw new ConflictException(`Mã trạm làm việc ${code} đã tồn tại.`);
    }
    const row = await this.prisma.mrpWorkcenter.create({
      data: {
        companyId,
        code,
        name: input.name,
        capacity: input.capacity,
        costPerHour: input.costPerHour,
        efficiency: input.efficiency,
        createdBy: userId ?? null,
      },
    });
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      capacity: row.capacity,
      costPerHour: row.costPerHour,
      efficiency: row.efficiency,
    };
  }

  async listBoms(includeInactive = false): Promise<MrpBomDto[]> {
    const companyId = this.requireCompanyId();
    const [rows, products] = await Promise.all([
      this.prisma.mrpBom.findMany({
        where: {
          companyId,
          isArchived: false,
          ...(includeInactive ? {} : { isActive: true }),
        },
        include: {
          lines: true,
          operations: {
            include: { workcenter: true },
            orderBy: { sequence: 'asc' },
          },
        },
        orderBy: [{ createdAt: 'desc' }],
      }),
      this.prisma.productTemplate.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);
    const prodMap = new Map(products.map((p) => [p.id, p.name]));
    return rows.map((b) => this.toBomDto(b, prodMap));
  }

  async createBom(input: CreateBomInput): Promise<MrpBomDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const count = await this.prisma.mrpBom.count({ where: { companyId } });
    const code = `BOM/${new Date().getUTCFullYear()}/${String(count + 1).padStart(4, '0')}`;

    const created = await this.prisma.mrpBom.create({
      data: {
        companyId,
        code,
        productId: input.productId,
        productQty: input.productQty,
        version: 1,
        isActive: true,
        byproducts: input.byproducts as unknown as Prisma.InputJsonValue,
        note: input.note ?? null,
        createdBy: userId ?? null,
        lines: {
          create: input.lines.map((l) => ({
            componentProductId: l.componentProductId,
            componentName: l.componentName,
            quantity: l.quantity,
          })),
        },
        operations: {
          create: input.operations.map((o) => ({
            workcenterId: o.workcenterId,
            name: o.name,
            sequence: o.sequence,
            durationMinutes: o.durationMinutes,
            instructions: o.instructions ?? null,
          })),
        },
      },
      include: {
        lines: true,
        operations: {
          include: { workcenter: true },
          orderBy: { sequence: 'asc' },
        },
      },
    });

    const prod = await this.prisma.productTemplate.findUnique({
      where: { id: created.productId },
      select: { id: true, name: true },
    });
    return this.toBomDto(
      created,
      new Map(prod ? [[prod.id, prod.name]] : []),
    );
  }

  async listProductions(filters: {
    state?: string;
  }): Promise<MrpProductionDto[]> {
    const companyId = this.requireCompanyId();
    const [rows, products] = await Promise.all([
      this.prisma.mrpProduction.findMany({
        where: {
          companyId,
          isArchived: false,
          ...(filters.state ? { state: filters.state } : {}),
        },
        include: {
          bom: true,
          workorders: {
            include: { workcenter: true },
            orderBy: { sequence: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.productTemplate.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);
    const prodMap = new Map(products.map((p) => [p.id, p.name]));
    return rows.map((r) => this.toProductionDto(r, prodMap));
  }

  async getProductionById(id: string): Promise<MrpProductionDto> {
    const companyId = this.requireCompanyId();
    const [row, products] = await Promise.all([
      this.prisma.mrpProduction.findFirst({
        where: { id, companyId, isArchived: false },
        include: {
          bom: true,
          workorders: {
            include: { workcenter: true },
            orderBy: { sequence: 'asc' },
          },
        },
      }),
      this.prisma.productTemplate.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);
    if (!row) throw new NotFoundException(`MrpProduction ${id} not found`);
    return this.toProductionDto(
      row,
      new Map(products.map((p) => [p.id, p.name])),
    );
  }

  async createProduction(
    input: CreateProductionInput,
  ): Promise<MrpProductionDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const bom = await this.prisma.mrpBom.findFirst({
      where: { id: input.bomId, companyId, isArchived: false },
      include: { operations: { orderBy: { sequence: 'asc' } } },
    });
    if (!bom) throw new NotFoundException(`BOM ${input.bomId} not found`);

    const count = await this.prisma.mrpProduction.count({
      where: { companyId },
    });
    const code = `MO/${new Date().getUTCFullYear()}/${String(count + 1).padStart(4, '0')}`;

    const created = await this.prisma.mrpProduction.create({
      data: {
        companyId,
        code,
        productId: bom.productId,
        bomId: bom.id,
        qtyToProduce: input.qtyToProduce,
        qtyProduced: 0,
        state: 'draft',
        scheduledDate: input.scheduledDate
          ? new Date(input.scheduledDate)
          : new Date(),
        note: input.note ?? null,
        createdBy: userId ?? null,
        workorders: {
          create: bom.operations.map((op) => ({
            companyId,
            workcenterId: op.workcenterId,
            name: op.name,
            sequence: op.sequence,
            state: 'pending',
            durationExpectedMin:
              (op.durationMinutes / bom.productQty) * input.qtyToProduce,
            instructions: op.instructions,
          })),
        },
      },
      include: {
        bom: true,
        workorders: {
          include: { workcenter: true },
          orderBy: { sequence: 'asc' },
        },
      },
    });

    await this.chatter.logSystemNote({
      resModel: 'mrp.production',
      resId: created.id,
      body: `Tạo Lệnh sản xuất ${created.code} (${created.qtyToProduce} thành phẩm theo ${bom.code} v${bom.version}).`,
    });

    return this.getProductionById(created.id);
  }

  async confirmProduction(id: string): Promise<MrpProductionDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const mo = await this.prisma.mrpProduction.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!mo) throw new NotFoundException(`MrpProduction ${id} not found`);
    if (mo.state !== 'draft') {
      throw new BadRequestException('Chỉ xác nhận được Lệnh sản xuất nháp.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.mrpProduction.update({
        where: { id },
        data: { state: 'confirmed', updatedBy: userId ?? null },
      });

      // Auto-generate manufacturing quality checks if any active QualityPoints match
      const points = await tx.qualityPoint.findMany({
        where: {
          companyId,
          triggerOperation: 'manufacturing',
          isArchived: false,
          OR: [{ productId: null }, { productId: mo.productId }],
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
            productionId: mo.id,
            productId: mo.productId,
            checkType: pt.checkType,
            state: 'pending',
            createdBy: userId ?? null,
          },
        });
      }
    });

    return this.getProductionById(id);
  }

  async completeProduction(
    id: string,
    overrideQtyProduced?: number,
  ): Promise<MrpProductionDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId() ?? null;
    const { locations } =
      await this.inventory.ensureDefaultWarehouseAndLocations(companyId);

    await this.prisma.$transaction(async (tx) => {
      const mo = await tx.mrpProduction.findFirst({
        where: { id, companyId, isArchived: false },
        include: {
          bom: { include: { lines: true } },
          workorders: { include: { workcenter: true } },
          qualityChecks: { where: { state: 'pending', isArchived: false } },
        },
      });
      if (!mo) throw new NotFoundException(`MrpProduction ${id} not found`);
      if (mo.state === 'done') {
        throw new BadRequestException('Lệnh sản xuất đã hoàn tất trước đó.');
      }
      if (mo.state === 'cancel') {
        throw new BadRequestException('Lệnh sản xuất đã bị hủy.');
      }
      if (mo.qualityChecks.length > 0) {
        throw new BadRequestException(
          `Không thể hoàn tất ${mo.code}: còn ${mo.qualityChecks.length} phiếu Kiểm tra Chất lượng chưa hoàn tất.`,
        );
      }

      const qtyProduced =
        overrideQtyProduced !== undefined && overrideQtyProduced > 0
          ? overrideQtyProduced
          : mo.qtyToProduce;
      const ratio = qtyProduced / mo.bom.productQty;

      // 1. Consume raw materials from Internal Stock -> Production Location
      const compProducts = await tx.productTemplate.findMany({
        where: {
          id: { in: mo.bom.lines.map((l) => l.componentProductId) },
        },
      });
      const compCostMap = new Map(
        compProducts.map((p) => [p.id, p.standardCost]),
      );

      let rawMaterialCost = 0;
      for (const line of mo.bom.lines) {
        const consumeQty = Math.round(line.quantity * ratio * 1000) / 1000;
        const unitCost = compCostMap.get(line.componentProductId) ?? 0;
        rawMaterialCost += consumeQty * unitCost;

        await tx.stockMove.create({
          data: {
            companyId,
            productionId: mo.id,
            productId: line.componentProductId,
            description: `Tiêu thụ nguyên liệu cho ${mo.code}: ${line.componentName}`,
            locationId: locations.internal,
            locationDestId: locations.production,
            demandQty: consumeQty,
            doneQty: consumeQty,
            unitCost,
            state: 'done',
          },
        });

        await this.inventory.adjustQuantInTx(
          tx,
          companyId,
          line.componentProductId,
          locations.internal,
          null,
          -consumeQty,
          unitCost,
        );
      }

      // 2. Compute workcenter labor/machine cost
      let workcenterCost = 0;
      for (const wo of mo.workorders) {
        const minutes = wo.durationActualMin || wo.durationExpectedMin;
        workcenterCost += (minutes / 60) * wo.workcenter.costPerHour;
        if (wo.state !== 'done') {
          await tx.mrpWorkorder.update({
            where: { id: wo.id },
            data: {
              state: 'done',
              durationActualMin: minutes,
              qtyProduced: wo.qtyProduced || qtyProduced,
              completedAt: new Date(),
            },
          });
        }
      }

      const totalCost = Math.round(rawMaterialCost + workcenterCost);
      const unitCost = qtyProduced > 0 ? Math.round(totalCost / qtyProduced) : 0;

      // 3. Receive finished product from Production -> Internal Stock
      await tx.stockMove.create({
        data: {
          companyId,
          productionId: mo.id,
          productId: mo.productId,
          description: `Nhập thành phẩm từ ${mo.code}`,
          locationId: locations.production,
          locationDestId: locations.internal,
          demandQty: qtyProduced,
          doneQty: qtyProduced,
          unitCost,
          state: 'done',
        },
      });

      await this.inventory.adjustQuantInTx(
        tx,
        companyId,
        mo.productId,
        locations.internal,
        null,
        qtyProduced,
        unitCost,
      );

      // 4. Receive any BOM byproducts into Internal Stock
      const byproducts =
        (mo.bom.byproducts as unknown as Array<{
          productId: string;
          productName: string;
          quantity: number;
        }>) || [];
      for (const bp of byproducts) {
        const bpQty = Math.round(bp.quantity * ratio * 1000) / 1000;
        if (bpQty <= 0) continue;
        await tx.stockMove.create({
          data: {
            companyId,
            productionId: mo.id,
            productId: bp.productId,
            description: `Nhập phụ phẩm từ ${mo.code}: ${bp.productName}`,
            locationId: locations.production,
            locationDestId: locations.internal,
            demandQty: bpQty,
            doneQty: bpQty,
            unitCost: 0,
            state: 'done',
          },
        });
        await this.inventory.adjustQuantInTx(
          tx,
          companyId,
          bp.productId,
          locations.internal,
          null,
          bpQty,
          0,
        );
      }

      await tx.mrpProduction.update({
        where: { id: mo.id },
        data: {
          state: 'done',
          qtyProduced,
          unitCost,
          totalCost,
          completedAt: new Date(),
          updatedBy: userId,
        },
      });
    });

    await this.chatter.logSystemNote({
      resModel: 'mrp.production',
      resId: id,
      body: `Hoàn tất Lệnh sản xuất, đã trừ nguyên liệu theo BOM và nhập thành phẩm vào kho.`,
    });

    return this.getProductionById(id);
  }

  private toBomDto(
    b: Prisma.MrpBomGetPayload<{
      include: {
        lines: true;
        operations: { include: { workcenter: true } };
      };
    }>,
    prodMap: Map<string, string>,
  ): MrpBomDto {
    return {
      id: b.id,
      code: b.code,
      productId: b.productId,
      productName: prodMap.get(b.productId),
      productQty: b.productQty,
      version: b.version,
      isActive: b.isActive,
      byproducts: (b.byproducts as unknown as MrpBomDto['byproducts']) || [],
      note: b.note,
      lines: b.lines.map((l) => ({
        id: l.id,
        componentProductId: l.componentProductId,
        componentName: l.componentName,
        quantity: l.quantity,
      })),
      operations: b.operations.map((o) => ({
        id: o.id,
        workcenterId: o.workcenterId,
        workcenterName: o.workcenter.name,
        name: o.name,
        sequence: o.sequence,
        durationMinutes: o.durationMinutes,
        instructions: o.instructions,
      })),
    };
  }

  private toProductionDto(
    r: Prisma.MrpProductionGetPayload<{
      include: {
        bom: true;
        workorders: { include: { workcenter: true } };
      };
    }>,
    prodMap: Map<string, string>,
  ): MrpProductionDto {
    return {
      id: r.id,
      code: r.code,
      productId: r.productId,
      productName: prodMap.get(r.productId),
      bomId: r.bomId,
      bomCode: r.bom.code,
      bomVersion: r.bom.version,
      qtyToProduce: r.qtyToProduce,
      qtyProduced: r.qtyProduced,
      state: r.state as MrpProductionDto['state'],
      scheduledDate: r.scheduledDate.toISOString(),
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
      unitCost: r.unitCost,
      totalCost: r.totalCost,
      note: r.note,
      workorders: r.workorders.map((w) => ({
        id: w.id,
        productionId: w.productionId,
        productionCode: r.code,
        productName: prodMap.get(r.productId),
        workcenterId: w.workcenterId,
        workcenterName: w.workcenter.name,
        name: w.name,
        sequence: w.sequence,
        state: w.state as 'pending' | 'in_progress' | 'paused' | 'done',
        durationExpectedMin: w.durationExpectedMin,
        durationActualMin: w.durationActualMin,
        qtyToProduce: r.qtyToProduce,
        qtyProduced: w.qtyProduced,
        qtyScrap: w.qtyScrap,
        instructions: w.instructions,
        startedAt: w.startedAt ? w.startedAt.toISOString() : null,
        completedAt: w.completedAt ? w.completedAt.toISOString() : null,
      })),
      createdAt: r.createdAt.toISOString(),
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
