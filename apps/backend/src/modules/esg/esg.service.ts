import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  CreateEsgEmissionInput,
  CreateEsgMetricInput,
  EsgDashboardDto,
  EsgEmissionEntryDto,
  EsgMetricDto,
  EsgScope,
} from '@erp/shared';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';

const DEFAULT_FACTORS: Record<string, number> = {
  kwh: 0.6766, // Vietnam grid electricity kg CO2e / kWh
  l: 2.31, // Petrol kg CO2e / liter
  lit: 2.31,
  diesel: 2.68,
  m3: 0.344, // Water kg CO2e / m3
  km: 0.15, // Business travel kg CO2e / km
};

@Injectable()
export class EsgService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async listEmissions(filters: {
    period?: string;
    scope?: string;
  }): Promise<EsgEmissionEntryDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.esgEmissionEntry.findMany({
      where: {
        companyId,
        isArchived: false,
        ...(filters.period ? { period: filters.period } : {}),
        ...(filters.scope ? { scope: filters.scope } : {}),
      },
      orderBy: { date: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      companyId: r.companyId,
      date: r.date.toISOString(),
      period: r.period,
      scope: r.scope as EsgScope,
      category: r.category,
      activityLabel: r.activityLabel,
      quantity: r.quantity,
      unit: r.unit,
      emissionFactor: r.emissionFactor,
      co2eKg: r.co2eKg,
      sourceMoveId: r.sourceMoveId,
      note: r.note,
    }));
  }

  async createEmission(
    input: CreateEsgEmissionInput,
  ): Promise<EsgEmissionEntryDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const factor =
      input.emissionFactor !== undefined
        ? input.emissionFactor
        : (DEFAULT_FACTORS[input.unit.toLowerCase()] ?? 0.5);
    const co2eKg = Math.round(input.quantity * factor * 100) / 100;

    const created = await this.prisma.esgEmissionEntry.create({
      data: {
        companyId,
        date: input.date ? new Date(input.date) : new Date(),
        period: input.period,
        scope: input.scope,
        category: input.category,
        activityLabel: input.activityLabel,
        quantity: input.quantity,
        unit: input.unit,
        emissionFactor: factor,
        co2eKg,
        sourceMoveId: input.sourceMoveId ?? null,
        note: input.note ?? null,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      },
    });

    return {
      id: created.id,
      companyId: created.companyId,
      date: created.date.toISOString(),
      period: created.period,
      scope: created.scope as EsgScope,
      category: created.category,
      activityLabel: created.activityLabel,
      quantity: created.quantity,
      unit: created.unit,
      emissionFactor: created.emissionFactor,
      co2eKg: created.co2eKg,
      sourceMoveId: created.sourceMoveId,
      note: created.note,
    };
  }

  async extractFromAccountingBills(): Promise<{ createdCount: number }> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const [bills, existing] = await Promise.all([
      this.prisma.accountMove.findMany({
        where: {
          companyId,
          moveType: 'in_invoice',
          state: 'posted',
          isArchived: false,
        },
        include: { lines: true },
      }),
      this.prisma.esgEmissionEntry.findMany({
        where: { companyId, sourceMoveId: { not: null }, isArchived: false },
        select: { sourceMoveId: true },
      }),
    ]);

    const importedIds = new Set(existing.map((e) => e.sourceMoveId));
    let createdCount = 0;

    for (const bill of bills) {
      if (importedIds.has(bill.id)) continue;
      const d = bill.invoiceDate;
      const quarter = Math.floor(d.getUTCMonth() / 3) + 1;
      const period = `${d.getUTCFullYear()}-Q${quarter}`;

      // Spend-based emission factor: 0.00012 kg CO2e per VND (120 kg per 1M VND)
      const spendFactor = 0.00012;
      const co2eKg = Math.round(bill.amountUntaxed * spendFactor * 100) / 100;

      await this.prisma.esgEmissionEntry.create({
        data: {
          companyId,
          date: bill.invoiceDate,
          period,
          scope: 'scope_3',
          category: 'Chuỗi cung ứng & Mua hàng',
          activityLabel: `Trích xuất từ hóa đơn mua ${bill.code}`,
          quantity: bill.amountUntaxed,
          unit: 'VND',
          emissionFactor: spendFactor,
          co2eKg,
          sourceMoveId: bill.id,
          note: bill.ref || bill.note || null,
          createdBy: userId ?? null,
          updatedBy: userId ?? null,
        },
      });
      createdCount += 1;
    }

    return { createdCount };
  }

  async listMetrics(): Promise<EsgMetricDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.esgMetric.findMany({
      where: { companyId, isArchived: false },
      orderBy: [{ period: 'desc' }, { pillar: 'asc' }],
    });
    return rows.map((m) => ({
      id: m.id,
      companyId: m.companyId,
      period: m.period,
      pillar: m.pillar as EsgMetricDto['pillar'],
      name: m.name,
      value: m.value,
      unit: m.unit,
      targetValue: m.targetValue,
      note: m.note,
    }));
  }

  async createMetric(input: CreateEsgMetricInput): Promise<EsgMetricDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const created = await this.prisma.esgMetric.create({
      data: {
        companyId,
        period: input.period,
        pillar: input.pillar,
        name: input.name,
        value: input.value,
        unit: input.unit,
        targetValue: input.targetValue ?? null,
        note: input.note ?? null,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      },
    });
    return {
      id: created.id,
      companyId: created.companyId,
      period: created.period,
      pillar: created.pillar as EsgMetricDto['pillar'],
      name: created.name,
      value: created.value,
      unit: created.unit,
      targetValue: created.targetValue,
      note: created.note,
    };
  }

  async getDashboard(): Promise<EsgDashboardDto> {
    const [emissions, metrics] = await Promise.all([
      this.listEmissions({}),
      this.listMetrics(),
    ]);

    const byScope = { scope_1: 0, scope_2: 0, scope_3: 0 };
    const periodMap = new Map<
      string,
      { period: string; scope_1: number; scope_2: number; scope_3: number; total: number }
    >();

    for (const e of emissions) {
      byScope[e.scope] += e.co2eKg;
      const p = periodMap.get(e.period) || {
        period: e.period,
        scope_1: 0,
        scope_2: 0,
        scope_3: 0,
        total: 0,
      };
      p[e.scope] += e.co2eKg;
      p.total += e.co2eKg;
      periodMap.set(e.period, p);
    }

    const totalCo2eKg =
      Math.round((byScope.scope_1 + byScope.scope_2 + byScope.scope_3) * 100) /
      100;

    return {
      totalCo2eKg,
      totalCo2eTonnes: Math.round((totalCo2eKg / 1000) * 1000) / 1000,
      byScope: {
        scope_1: Math.round(byScope.scope_1 * 100) / 100,
        scope_2: Math.round(byScope.scope_2 * 100) / 100,
        scope_3: Math.round(byScope.scope_3 * 100) / 100,
      },
      byPeriod: Array.from(periodMap.values())
        .sort((a, b) => a.period.localeCompare(b.period))
        .map((p) => ({
          period: p.period,
          scope_1: Math.round(p.scope_1 * 100) / 100,
          scope_2: Math.round(p.scope_2 * 100) / 100,
          scope_3: Math.round(p.scope_3 * 100) / 100,
          total: Math.round(p.total * 100) / 100,
        })),
      metrics,
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
