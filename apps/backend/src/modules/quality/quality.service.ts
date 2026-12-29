import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateQualityPointInput,
  EvaluateQualityCheckInput,
  QualityAlertDto,
  QualityAlertStage,
  QualityCheckDto,
  QualityCheckType,
  QualityPointDto,
} from '@erp/shared';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';

@Injectable()
export class QualityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async listPoints(): Promise<QualityPointDto[]> {
    const companyId = this.requireCompanyId();
    const [rows, products] = await Promise.all([
      this.prisma.qualityPoint.findMany({
        where: { companyId, isArchived: false },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.productTemplate.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);
    const prodMap = new Map(products.map((p) => [p.id, p.name]));
    return rows.map((p) => ({
      id: p.id,
      name: p.name,
      triggerOperation: p.triggerOperation as QualityPointDto['triggerOperation'],
      productId: p.productId,
      productName: p.productId ? (prodMap.get(p.productId) ?? null) : null,
      checkType: p.checkType as QualityCheckType,
      normMin: p.normMin,
      normMax: p.normMax,
      normUnit: p.normUnit,
      instructions: p.instructions,
    }));
  }

  async createPoint(input: CreateQualityPointInput): Promise<QualityPointDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const created = await this.prisma.qualityPoint.create({
      data: {
        companyId,
        name: input.name,
        triggerOperation: input.triggerOperation,
        productId: input.productId ?? null,
        checkType: input.checkType,
        normMin: input.normMin ?? null,
        normMax: input.normMax ?? null,
        normUnit: input.normUnit ?? null,
        instructions: input.instructions ?? null,
        createdBy: userId ?? null,
      },
    });
    return {
      id: created.id,
      name: created.name,
      triggerOperation:
        created.triggerOperation as QualityPointDto['triggerOperation'],
      productId: created.productId,
      checkType: created.checkType as QualityCheckType,
      normMin: created.normMin,
      normMax: created.normMax,
      normUnit: created.normUnit,
      instructions: created.instructions,
    };
  }

  async listChecks(filters: {
    state?: string;
    pickingId?: string;
    productionId?: string;
  }): Promise<QualityCheckDto[]> {
    const companyId = this.requireCompanyId();
    const [rows, products] = await Promise.all([
      this.prisma.qualityCheck.findMany({
        where: {
          companyId,
          isArchived: false,
          ...(filters.state ? { state: filters.state } : {}),
          ...(filters.pickingId ? { pickingId: filters.pickingId } : {}),
          ...(filters.productionId
            ? { productionId: filters.productionId }
            : {}),
        },
        include: { point: true, picking: true, production: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.productTemplate.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);
    const prodMap = new Map(products.map((p) => [p.id, p.name]));

    return rows.map((c) => ({
      id: c.id,
      code: c.code,
      pointId: c.pointId,
      pointName: c.point.name,
      pickingId: c.pickingId,
      pickingCode: c.picking?.code ?? null,
      productionId: c.productionId,
      productionCode: c.production?.code ?? null,
      productId: c.productId,
      productName: c.productId ? (prodMap.get(c.productId) ?? null) : null,
      checkType: c.checkType as QualityCheckType,
      normMin: c.point.normMin,
      normMax: c.point.normMax,
      normUnit: c.point.normUnit,
      state: c.state as 'pending' | 'pass' | 'fail',
      measuredValue: c.measuredValue,
      photoUrl: c.photoUrl,
      note: c.note,
      checkedAt: c.checkedAt ? c.checkedAt.toISOString() : null,
      createdAt: c.createdAt.toISOString(),
    }));
  }

  async evaluateCheck(
    id: string,
    input: EvaluateQualityCheckInput,
  ): Promise<{ check: QualityCheckDto; alert?: QualityAlertDto }> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const check = await this.prisma.qualityCheck.findFirst({
      where: { id, companyId, isArchived: false },
      include: { point: true, picking: true, production: true },
    });
    if (!check) throw new NotFoundException(`QualityCheck ${id} not found`);

    let isPassed = input.passed ?? true;
    if (
      check.checkType === 'measure' &&
      input.measuredValue !== undefined &&
      input.measuredValue !== null
    ) {
      const minOk =
        check.point.normMin === null ||
        input.measuredValue >= check.point.normMin;
      const maxOk =
        check.point.normMax === null ||
        input.measuredValue <= check.point.normMax;
      isPassed = minOk && maxOk;
    }

    const nextState = isPassed ? 'pass' : 'fail';

    const { createdAlert } = await this.prisma.$transaction(async (tx) => {
      await tx.qualityCheck.update({
        where: { id },
        data: {
          state: nextState,
          measuredValue: input.measuredValue ?? null,
          photoUrl: input.photoUrl ?? null,
          note: input.note ?? null,
          checkedAt: new Date(),
          updatedBy: userId ?? null,
        },
      });

      let alertRow = null;
      if (nextState === 'fail') {
        const count = await tx.qualityAlert.count({ where: { companyId } });
        const alertCode = `QA/${new Date().getUTCFullYear()}/${String(count + 1).padStart(4, '0')}`;
        alertRow = await tx.qualityAlert.create({
          data: {
            companyId,
            code: alertCode,
            title: `Không đạt QC ${check.code}: ${check.point.name}`,
            checkId: check.id,
            productId: check.productId,
            stage: 'new',
            priority: 3,
            rootCause: input.note || 'Thông số không đạt tiêu chuẩn kiểm tra',
            createdBy: userId ?? null,
          },
        });
      }

      return { createdAlert: alertRow };
    });

    const allChecks = await this.listChecks({});
    const updatedDto = allChecks.find((c) => c.id === id)!;
    const alertDto = createdAlert
      ? (await this.listAlerts()).find((a) => a.id === createdAlert.id)
      : undefined;

    return { check: updatedDto, alert: alertDto };
  }

  async listAlerts(): Promise<QualityAlertDto[]> {
    const companyId = this.requireCompanyId();
    const [rows, products] = await Promise.all([
      this.prisma.qualityAlert.findMany({
        where: { companyId, isArchived: false },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.productTemplate.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);
    const prodMap = new Map(products.map((p) => [p.id, p.name]));
    return rows.map((a) => ({
      id: a.id,
      code: a.code,
      title: a.title,
      checkId: a.checkId,
      productId: a.productId,
      productName: a.productId ? (prodMap.get(a.productId) ?? null) : null,
      stage: a.stage as QualityAlertStage,
      priority: a.priority,
      rootCause: a.rootCause,
      correctiveAction: a.correctiveAction,
      createdAt: a.createdAt.toISOString(),
    }));
  }

  async updateAlertStage(
    id: string,
    body: {
      stage: QualityAlertStage;
      rootCause?: string;
      correctiveAction?: string;
    },
  ): Promise<QualityAlertDto> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.qualityAlert.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) throw new NotFoundException(`QualityAlert ${id} not found`);

    await this.prisma.qualityAlert.update({
      where: { id },
      data: {
        stage: body.stage,
        ...(body.rootCause !== undefined ? { rootCause: body.rootCause } : {}),
        ...(body.correctiveAction !== undefined
          ? { correctiveAction: body.correctiveAction }
          : {}),
      },
    });
    const all = await this.listAlerts();
    return all.find((a) => a.id === id)!;
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
