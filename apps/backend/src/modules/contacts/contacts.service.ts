import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreatePartnerInput,
  PartnerAddressDto,
  PartnerDto,
  UpdatePartnerInput,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { ChatterService } from '../../core/chatter/chatter.service';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';

@Injectable()
export class ContactsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly chatter: ChatterService,
  ) {}

  async list(filters: {
    search?: string;
    isCustomer?: boolean;
    isVendor?: boolean;
    isEmployee?: boolean;
    archived?: boolean;
  }): Promise<PartnerDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.resPartner.findMany({
      where: {
        companyId,
        isArchived: filters.archived ?? false,
        ...(filters.isCustomer !== undefined
          ? { isCustomer: filters.isCustomer }
          : {}),
        ...(filters.isVendor !== undefined
          ? { isVendor: filters.isVendor }
          : {}),
        ...(filters.isEmployee !== undefined
          ? { isEmployee: filters.isEmployee }
          : {}),
        ...(filters.search
          ? {
              OR: [
                { name: { contains: filters.search, mode: 'insensitive' } },
                { email: { contains: filters.search, mode: 'insensitive' } },
                { phone: { contains: filters.search, mode: 'insensitive' } },
                { taxCode: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: { addresses: true },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((r) => this.toDto(r));
  }

  async getById(id: string): Promise<PartnerDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.resPartner.findFirst({
      where: { id, companyId, isArchived: false },
      include: { addresses: true },
    });
    if (!row) {
      throw new NotFoundException(`Partner ${id} not found`);
    }
    return this.toDto(row);
  }

  importContacts(rows: Omit<CreatePartnerInput, 'parentId' | 'addresses' | 'customFields'>[]) {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId() ?? null;
    return this.prisma.resPartner.createMany({
      data: rows.map(row => ({ ...row, companyId, createdBy: userId, updatedBy: userId })),
    });
  }

  async create(input: CreatePartnerInput): Promise<PartnerDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const created = await this.prisma.resPartner.create({
      data: {
        companyId,
        parentId: input.parentId ?? null,
        name: input.name,
        isCompany: input.isCompany,
        isCustomer: input.isCustomer,
        isVendor: input.isVendor,
        isEmployee: input.isEmployee,
        taxCode: input.taxCode ?? null,
        email: input.email ?? null,
        phone: input.phone ?? null,
        street: input.street ?? null,
        city: input.city ?? null,
        country: input.country,
        tags: input.tags,
        customFields: input.customFields as Prisma.InputJsonValue,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
        addresses: input.addresses.length
          ? {
              create: input.addresses.map((addr) => ({
                companyId,
                type: addr.type,
                label: addr.label,
                street: addr.street,
                city: addr.city ?? null,
                phone: addr.phone ?? null,
              })),
            }
          : undefined,
      },
      include: { addresses: true },
    });

    return this.toDto(created);
  }

  async update(id: string, input: UpdatePartnerInput): Promise<PartnerDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const existing = await this.prisma.resPartner.findFirst({
      where: { id, companyId, isArchived: false },
      include: { addresses: true },
    });
    if (!existing) {
      throw new NotFoundException(`Partner ${id} not found`);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.addresses) {
        await tx.resPartnerAddress.deleteMany({ where: { partnerId: id } });
      }

      return tx.resPartner.update({
        where: { id },
        data: {
          ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.isCompany !== undefined
            ? { isCompany: input.isCompany }
            : {}),
          ...(input.isCustomer !== undefined
            ? { isCustomer: input.isCustomer }
            : {}),
          ...(input.isVendor !== undefined ? { isVendor: input.isVendor } : {}),
          ...(input.isEmployee !== undefined
            ? { isEmployee: input.isEmployee }
            : {}),
          ...(input.taxCode !== undefined ? { taxCode: input.taxCode } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.street !== undefined ? { street: input.street } : {}),
          ...(input.city !== undefined ? { city: input.city } : {}),
          ...(input.country !== undefined ? { country: input.country } : {}),
          ...(input.tags !== undefined ? { tags: input.tags } : {}),
          ...(input.customFields !== undefined
            ? { customFields: input.customFields as Prisma.InputJsonValue }
            : {}),
          updatedBy: userId ?? null,
          ...(input.addresses
            ? {
                addresses: {
                  create: input.addresses.map((addr) => ({
                    companyId,
                    type: addr.type,
                    label: addr.label,
                    street: addr.street,
                    city: addr.city ?? null,
                    phone: addr.phone ?? null,
                  })),
                },
              }
            : {}),
        },
        include: { addresses: true },
      });
    });

    if (userId) {
      await this.chatter.trackFieldChanges({
        companyId,
        authorId: userId,
        resModel: 'res.partner',
        resId: id,
        before: existing as unknown as Record<string, unknown>,
        after: updated as unknown as Record<string, unknown>,
        trackedFields: ['name', 'email', 'phone', 'taxCode', 'isCustomer', 'isVendor'],
      });
    }

    return this.toDto(updated);
  }

  async archive(id: string): Promise<{ id: string; isArchived: boolean }> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.resPartner.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) {
      throw new NotFoundException(`Partner ${id} not found`);
    }

    await this.prisma.resPartner.update({
      where: { id },
      data: { isArchived: true },
    });

    return { id, isArchived: true };
  }

  async restore(id: string): Promise<{ id: string; isArchived: boolean }> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.resPartner.findFirst({
      where: { id, companyId, isArchived: true },
    });
    if (!existing) {
      throw new NotFoundException(`Archived Partner ${id} not found`);
    }

    await this.prisma.resPartner.update({
      where: { id },
      data: { isArchived: false },
    });

    return { id, isArchived: false };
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
    parentId: string | null;
    name: string;
    isCompany: boolean;
    isCustomer: boolean;
    isVendor: boolean;
    isEmployee: boolean;
    taxCode: string | null;
    email: string | null;
    phone: string | null;
    street: string | null;
    city: string | null;
    country: string;
    tags: string[];
    customFields: Prisma.JsonValue;
    isArchived: boolean;
    createdAt: Date;
    updatedAt: Date;
    addresses: Array<{
      id: string;
      type: string;
      label: string;
      street: string;
      city: string | null;
      phone: string | null;
    }>;
  }): PartnerDto {
    return {
      id: row.id,
      companyId: row.companyId,
      parentId: row.parentId,
      name: row.name,
      isCompany: row.isCompany,
      isCustomer: row.isCustomer,
      isVendor: row.isVendor,
      isEmployee: row.isEmployee,
      taxCode: row.taxCode,
      email: row.email,
      phone: row.phone,
      street: row.street,
      city: row.city,
      country: row.country,
      tags: row.tags,
      addresses: row.addresses.map((a) => ({
        id: a.id,
        type: a.type as PartnerAddressDto['type'],
        label: a.label,
        street: a.street,
        city: a.city,
        phone: a.phone,
      })),
      customFields: (row.customFields as Record<string, unknown>) ?? {},
      isArchived: row.isArchived,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
