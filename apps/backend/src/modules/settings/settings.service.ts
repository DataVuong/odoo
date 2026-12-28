import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CompanyDto,
  CreateCurrencyInput,
  CreateSequenceInput,
  CreateTaxInput,
  CurrencyDto,
  RoleDto,
  SequenceDto,
  TaxDto,
  UpdateCompanyInput,
} from '@erp/shared';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async getActiveCompany(): Promise<CompanyDto> {
    const companyId = this.requireCompanyId();
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
    });
    if (!company) {
      throw new NotFoundException(`Company ${companyId} not found`);
    }
    return {
      id: company.id,
      name: company.name,
      code: company.code,
      currency: company.currency,
      logoUrl: company.logoUrl,
    };
  }

  async updateActiveCompany(input: UpdateCompanyInput): Promise<CompanyDto> {
    const companyId = this.requireCompanyId();
    const updated = await this.prisma.company.update({
      where: { id: companyId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
      },
    });
    return {
      id: updated.id,
      name: updated.name,
      code: updated.code,
      currency: updated.currency,
      logoUrl: updated.logoUrl,
    };
  }

  async listRoles(): Promise<RoleDto[]> {
    const companyId = this.requireCompanyId();
    const roles = await this.prisma.role.findMany({
      where: { companyId, isArchived: false },
      include: { permissions: { include: { permission: true } } },
      orderBy: { name: 'asc' },
    });
    return roles.map((r) => ({
      id: r.id,
      name: r.name,
      permissions: r.permissions.map((p) => p.permission.code),
    }));
  }

  async listTaxes(): Promise<TaxDto[]> {
    const companyId = this.requireCompanyId();
    const taxes = await this.prisma.accountTax.findMany({
      where: { companyId },
      orderBy: { rate: 'asc' },
    });
    return taxes.map((t) => ({
      id: t.id,
      companyId: t.companyId,
      name: t.name,
      rate: t.rate,
      type: t.type as TaxDto['type'],
      isArchived: t.isArchived,
    }));
  }

  async createTax(input: CreateTaxInput): Promise<TaxDto> {
    const companyId = this.requireCompanyId();
    const created = await this.prisma.accountTax.create({
      data: {
        companyId,
        name: input.name,
        rate: input.rate,
        type: input.type,
      },
    });
    return {
      id: created.id,
      companyId: created.companyId,
      name: created.name,
      rate: created.rate,
      type: created.type as TaxDto['type'],
      isArchived: created.isArchived,
    };
  }

  async setTaxArchived(id: string, isArchived: boolean): Promise<TaxDto> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.accountTax.findFirst({
      where: { id, companyId },
    });
    if (!existing) throw new NotFoundException(`Tax ${id} not found`);
    const updated = await this.prisma.accountTax.update({
      where: { id },
      data: { isArchived },
    });
    return {
      id: updated.id,
      companyId: updated.companyId,
      name: updated.name,
      rate: updated.rate,
      type: updated.type as TaxDto['type'],
      isArchived: updated.isArchived,
    };
  }

  async listCurrencies(): Promise<CurrencyDto[]> {
    const rows = await this.prisma.resCurrency.findMany({
      orderBy: { code: 'asc' },
    });
    return rows.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      symbol: c.symbol,
      rateToBase: c.rateToBase,
      isActive: c.isActive,
    }));
  }

  async upsertCurrency(input: CreateCurrencyInput): Promise<CurrencyDto> {
    const row = await this.prisma.resCurrency.upsert({
      where: { code: input.code },
      update: {
        name: input.name,
        symbol: input.symbol,
        rateToBase: input.rateToBase,
      },
      create: {
        code: input.code,
        name: input.name,
        symbol: input.symbol,
        rateToBase: input.rateToBase,
      },
    });
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      symbol: row.symbol,
      rateToBase: row.rateToBase,
      isActive: row.isActive,
    };
  }

  async listSequences(): Promise<SequenceDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.irSequence.findMany({
      where: { companyId },
      orderBy: { code: 'asc' },
    });
    return rows.map((s) => ({
      id: s.id,
      companyId: s.companyId,
      code: s.code,
      name: s.name,
      prefix: s.prefix,
      padding: s.padding,
      nextNumber: s.nextNumber,
      step: s.step,
    }));
  }

  async createSequence(input: CreateSequenceInput): Promise<SequenceDto> {
    const companyId = this.requireCompanyId();
    const created = await this.prisma.irSequence.create({
      data: {
        companyId,
        code: input.code,
        name: input.name,
        prefix: input.prefix,
        padding: input.padding,
        step: input.step,
      },
    });
    return {
      id: created.id,
      companyId: created.companyId,
      code: created.code,
      name: created.name,
      prefix: created.prefix,
      padding: created.padding,
      nextNumber: created.nextNumber,
      step: created.step,
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) {
      throw new NotFoundException('Active company context is required');
    }
    return companyId;
  }
}
