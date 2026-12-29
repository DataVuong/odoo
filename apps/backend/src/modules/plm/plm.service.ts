import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateEcoInput,
  EcoChangeItem,
  EcoStage,
  MrpEcoDto,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';

@Injectable()
export class PlmService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async listEcos(): Promise<MrpEcoDto[]> {
    const companyId = this.requireCompanyId();
    const [rows, products] = await Promise.all([
      this.prisma.mrpEco.findMany({
        where: { companyId, isArchived: false },
        include: { bom: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.productTemplate.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);
    const prodMap = new Map(products.map((p) => [p.id, p.name]));
    return rows.map((r) => this.toDto(r, prodMap));
  }

  async createEco(input: CreateEcoInput): Promise<MrpEcoDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const bom = await this.prisma.mrpBom.findFirst({
      where: { id: input.bomId, companyId, isArchived: false },
    });
    if (!bom) throw new NotFoundException(`BOM ${input.bomId} not found`);

    const count = await this.prisma.mrpEco.count({ where: { companyId } });
    const code = `ECO/${new Date().getUTCFullYear()}/${String(count + 1).padStart(4, '0')}`;

    const created = await this.prisma.mrpEco.create({
      data: {
        companyId,
        code,
        name: input.name,
        bomId: bom.id,
        ecoType: input.ecoType,
        stage: 'new',
        proposedChanges: input.proposedChanges as unknown as Prisma.InputJsonValue,
        description: input.description ?? null,
        createdBy: userId ?? null,
      },
      include: { bom: true },
    });

    const prod = await this.prisma.productTemplate.findUnique({
      where: { id: bom.productId },
      select: { id: true, name: true },
    });
    return this.toDto(created, new Map(prod ? [[prod.id, prod.name]] : []));
  }

  async moveStage(id: string, stage: EcoStage): Promise<MrpEcoDto> {
    const companyId = this.requireCompanyId();
    if (stage === 'applied') {
      const res = await this.applyEco(id);
      return res.eco;
    }

    const existing = await this.prisma.mrpEco.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) throw new NotFoundException(`ECO ${id} not found`);
    if (existing.stage === 'applied') {
      throw new BadRequestException('ECO đã áp dụng không thể chuyển ngược giai đoạn.');
    }

    const updated = await this.prisma.mrpEco.update({
      where: { id },
      data: { stage },
      include: { bom: true },
    });
    const prod = await this.prisma.productTemplate.findUnique({
      where: { id: updated.bom.productId },
      select: { id: true, name: true },
    });
    return this.toDto(updated, new Map(prod ? [[prod.id, prod.name]] : []));
  }

  async applyEco(
    id: string,
  ): Promise<{ eco: MrpEcoDto; newBomId: string; newBomVersion: number }> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const result = await this.prisma.$transaction(async (tx) => {
      const eco = await tx.mrpEco.findFirst({
        where: { id, companyId, isArchived: false },
        include: {
          bom: { include: { lines: true, operations: true } },
        },
      });
      if (!eco) throw new NotFoundException(`ECO ${id} not found`);
      if (eco.stage === 'applied') {
        throw new BadRequestException('ECO này đã được áp dụng trước đó.');
      }

      const changes =
        (eco.proposedChanges as unknown as EcoChangeItem[]) || [];

      // Start from existing BOM lines and apply diff
      const nextLines = eco.bom.lines.map((l) => ({
        componentProductId: l.componentProductId,
        componentName: l.componentName,
        quantity: l.quantity,
      }));

      for (const ch of changes) {
        if (ch.action === 'add') {
          nextLines.push({
            componentProductId: ch.componentProductId,
            componentName: ch.componentName,
            quantity: ch.newQty ?? 1,
          });
        } else if (ch.action === 'update') {
          const found = nextLines.find(
            (l) => l.componentProductId === ch.componentProductId,
          );
          if (found && ch.newQty !== undefined) {
            found.quantity = ch.newQty;
          }
        } else if (ch.action === 'remove') {
          const idx = nextLines.findIndex(
            (l) => l.componentProductId === ch.componentProductId,
          );
          if (idx >= 0) nextLines.splice(idx, 1);
        }
      }

      const nextVersion = eco.bom.version + 1;
      const baseCode = eco.bom.code.replace(/-v\d+$/i, '');
      const nextCode = `${baseCode}-v${nextVersion}`;

      // Archive/deactivate old BOM version
      await tx.mrpBom.update({
        where: { id: eco.bom.id },
        data: { isActive: false },
      });

      const newBom = await tx.mrpBom.create({
        data: {
          companyId,
          code: nextCode,
          productId: eco.bom.productId,
          productQty: eco.bom.productQty,
          version: nextVersion,
          isActive: true,
          byproducts: eco.bom.byproducts as Prisma.InputJsonValue,
          note: `Nâng cấp từ ${eco.bom.code} qua ${eco.code}`,
          createdBy: userId ?? null,
          lines: { create: nextLines },
          operations: {
            create: eco.bom.operations.map((o) => ({
              workcenterId: o.workcenterId,
              name: o.name,
              sequence: o.sequence,
              durationMinutes: o.durationMinutes,
              instructions: o.instructions,
            })),
          },
        },
      });

      const updatedEco = await tx.mrpEco.update({
        where: { id: eco.id },
        data: {
          stage: 'applied',
          newBomId: newBom.id,
          appliedAt: new Date(),
          updatedBy: userId ?? null,
        },
        include: { bom: true },
      });

      return { updatedEco, newBom };
    });

    const prod = await this.prisma.productTemplate.findUnique({
      where: { id: result.newBom.productId },
      select: { id: true, name: true },
    });

    return {
      eco: this.toDto(
        result.updatedEco,
        new Map(prod ? [[prod.id, prod.name]] : []),
      ),
      newBomId: result.newBom.id,
      newBomVersion: result.newBom.version,
    };
  }

  private toDto(
    r: Prisma.MrpEcoGetPayload<{ include: { bom: true } }>,
    prodMap: Map<string, string>,
  ): MrpEcoDto {
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      bomId: r.bomId,
      bomCode: r.bom.code,
      bomVersion: r.bom.version,
      productName: prodMap.get(r.bom.productId),
      ecoType: r.ecoType as 'bom_change' | 'routing_change',
      stage: r.stage as EcoStage,
      proposedChanges: (r.proposedChanges as unknown as EcoChangeItem[]) || [],
      newBomId: r.newBomId,
      description: r.description,
      appliedAt: r.appliedAt ? r.appliedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
