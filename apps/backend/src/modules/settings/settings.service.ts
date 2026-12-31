import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import type {
  CompanyDto,
  CompanyUserDto,
  CreateCompanyUserInput,
  CreateCurrencyInput,
  CreateRoleInput,
  CreateSequenceInput,
  CreateTaxInput,
  CurrencyDto,
  PermissionDto,
  RoleDto,
  SequenceDto,
  TaxDto,
  UpdateCompanyInput,
  UpdateRoleInput,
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

  async listPermissions(): Promise<PermissionDto[]> {
    const rows = await this.prisma.permission.findMany({
      orderBy: [
        { moduleKey: 'asc' },
        { modelName: 'asc' },
        { action: 'asc' },
      ],
    });
    return rows.map((p) => ({
      id: p.id,
      code: p.code,
      moduleKey: p.moduleKey,
      modelName: p.modelName,
      action: p.action,
    }));
  }

  async createRole(input: CreateRoleInput): Promise<RoleDto> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.role.findFirst({
      where: { companyId, name: input.name, isArchived: false },
    });
    if (existing) {
      throw new ConflictException(`Vai trò "${input.name}" đã tồn tại.`);
    }

    const perms = input.permissionCodes.length
      ? await this.prisma.permission.findMany({
          where: { code: { in: input.permissionCodes } },
        })
      : [];

    const created = await this.prisma.$transaction(async (tx) => {
      const archived = await tx.role.findUnique({
        where: { companyId_name: { companyId, name: input.name } },
      });
      const role = archived
        ? await tx.role.update({
            where: { id: archived.id },
            data: { isArchived: false },
          })
        : await tx.role.create({
            data: { companyId, name: input.name },
          });
      if (archived) {
        await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      }
      if (perms.length) {
        await tx.rolePermission.createMany({
          data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })),
        });
      }
      return role;
    });

    return {
      id: created.id,
      name: created.name,
      permissions: perms.map((p) => p.code),
    };
  }

  async updateRole(id: string, input: UpdateRoleInput): Promise<RoleDto> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.role.findFirst({
      where: { id, companyId, isArchived: false },
      include: { permissions: { include: { permission: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy vai trò.');
    }

    if (input.name && input.name !== existing.name) {
      const dup = await this.prisma.role.findFirst({
        where: { companyId, name: input.name, id: { not: id } },
      });
      if (dup) {
        throw new ConflictException(`Vai trò "${input.name}" đã tồn tại.`);
      }
    }

    const perms =
      input.permissionCodes !== undefined
        ? await this.prisma.permission.findMany({
            where: { code: { in: input.permissionCodes } },
          })
        : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      const role = await tx.role.update({
        where: { id },
        data: { ...(input.name !== undefined ? { name: input.name } : {}) },
      });
      if (perms !== null) {
        await tx.rolePermission.deleteMany({ where: { roleId: id } });
        if (perms.length) {
          await tx.rolePermission.createMany({
            data: perms.map((p) => ({ roleId: id, permissionId: p.id })),
          });
        }
      }
      return role;
    });

    return {
      id: updated.id,
      name: updated.name,
      permissions:
        perms !== null
          ? perms.map((p) => p.code)
          : existing.permissions.map((p) => p.permission.code),
    };
  }

  async deleteRole(id: string): Promise<{ id: string }> {
    const companyId = this.requireCompanyId();
    const existing = await this.prisma.role.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy vai trò.');
    }
    if (existing.name.toLowerCase() === 'administrator') {
      throw new BadRequestException('Không thể xóa vai trò Administrator.');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { roleId: id } });
      await tx.role.update({ where: { id }, data: { isArchived: true } });
    });
    return { id };
  }

  async listUsers(): Promise<CompanyUserDto[]> {
    const companyId = this.requireCompanyId();
    const memberships = await this.prisma.userCompany.findMany({
      where: { companyId, user: { isArchived: false } },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            isActive: true,
            roles: {
              where: { role: { companyId, isArchived: false } },
              include: { role: { select: { id: true, name: true } } },
            },
          },
        },
      },
      orderBy: { user: { fullName: 'asc' } },
    });
    return memberships.map(({ user }) => ({
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      isActive: user.isActive,
      roles: user.roles.map((ur) => ur.role),
    }));
  }

  async createUser(input: CreateCompanyUserInput): Promise<CompanyUserDto> {
    const companyId = this.requireCompanyId();
    const email = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Email "${email}" đã tồn tại trong hệ thống.`);
    }

    const uniqueRoleIds = Array.from(new Set(input.roleIds));
    const validRoles = uniqueRoleIds.length
      ? await this.prisma.role.findMany({
          where: { companyId, id: { in: uniqueRoleIds }, isArchived: false },
          select: { id: true, name: true },
        })
      : [];
    if (validRoles.length !== uniqueRoleIds.length) {
      throw new BadRequestException('Danh sách vai trò không hợp lệ.');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          fullName: input.fullName.trim(),
          passwordHash,
          isActive: true,
        },
        select: { id: true, fullName: true, email: true, isActive: true },
      });
      await tx.userCompany.create({
        data: { userId: user.id, companyId, isDefault: true },
      });
      if (validRoles.length) {
        await tx.userRole.createMany({
          data: validRoles.map((r) => ({ userId: user.id, roleId: r.id })),
        });
      }
      return user;
    });

    return {
      ...created,
      roles: validRoles,
    };
  }

  async setUserRoles(
    userId: string,
    roleIds: string[],
  ): Promise<CompanyUserDto> {
    const companyId = this.requireCompanyId();
    const membership = await this.prisma.userCompany.findUnique({
      where: { userId_companyId: { userId, companyId } },
      include: {
        user: { select: { id: true, fullName: true, email: true, isActive: true } },
      },
    });
    if (!membership) {
      throw new NotFoundException('Người dùng không thuộc công ty này.');
    }

    const uniqueRoleIds = Array.from(new Set(roleIds));
    const validRoles = uniqueRoleIds.length
      ? await this.prisma.role.findMany({
          where: { companyId, id: { in: uniqueRoleIds }, isArchived: false },
          select: { id: true, name: true },
        })
      : [];
    if (validRoles.length !== uniqueRoleIds.length) {
      throw new BadRequestException('Danh sách vai trò không hợp lệ.');
    }

    await this.prisma.$transaction(async (tx) => {
      const companyRoles = await tx.role.findMany({
        where: { companyId },
        select: { id: true, name: true },
      });
      const adminRoleIds = companyRoles
        .filter((r) => r.name.toLowerCase() === 'administrator')
        .map((r) => r.id);
      if (adminRoleIds.length > 0) {
        const userHasAdmin = await tx.userRole.findFirst({
          where: { userId, roleId: { in: adminRoleIds } },
        });
        const keepsAdmin = validRoles.some((r) => adminRoleIds.includes(r.id));
        if (userHasAdmin && !keepsAdmin) {
          const activeAdminCount = await tx.userRole.count({
            where: {
              roleId: { in: adminRoleIds },
              user: {
                isActive: true,
                isArchived: false,
                companies: { some: { companyId } },
              },
            },
          });
          if (activeAdminCount <= 1) {
            throw new BadRequestException(
              'Hệ thống phải có ít nhất 1 Administrator.',
            );
          }
        }
      }
      await tx.userRole.deleteMany({
        where: {
          userId,
          roleId: { in: companyRoles.map((r) => r.id) },
        },
      });
      if (validRoles.length) {
        await tx.userRole.createMany({
          data: validRoles.map((r) => ({ userId, roleId: r.id })),
        });
      }
    });

    return {
      id: membership.user.id,
      fullName: membership.user.fullName,
      email: membership.user.email,
      isActive: membership.user.isActive,
      roles: validRoles,
    };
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
