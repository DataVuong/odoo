import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthLoginResponse, AuthTokensDto, UserDto } from '@erp/shared';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser, JwtPayload } from './auth.types';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(email: string, password: string): Promise<AuthLoginResponse> {
    const userRecord = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!userRecord || !userRecord.isActive || userRecord.isArchived) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await bcrypt.compare(password, userRecord.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const user = await this.loadUserForContext(userRecord.id);
    if (!user) {
      throw new UnauthorizedException('User has no active company');
    }

    const tokens = await this.issueTokens(user.id, user.email);
    const { permissions: _permissions, ...userDto } = user;
    void _permissions;

    return {
      tokens,
      user: userDto,
    };
  }

  async refresh(refreshToken: string): Promise<AuthTokensDto> {
    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(
        refreshToken,
        {
          secret:
            process.env.JWT_REFRESH_SECRET || 'change-me-refresh-secret',
        },
      );

      if (payload.type !== 'refresh') {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, email: true, isActive: true, isArchived: true },
      });

      if (!user || !user.isActive || user.isArchived) {
        throw new UnauthorizedException('User not active');
      }

      return this.issueTokens(user.id, user.email);
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async loadUserForContext(
    userId: string,
    requestedCompanyId?: string,
  ): Promise<AuthenticatedUser | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        companies: {
          include: { company: true },
        },
        roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    });

    if (!user || !user.isActive || user.isArchived) {
      return null;
    }

    const companies = user.companies
      .filter((uc) => !uc.company.isArchived)
      .map((uc) => ({
        id: uc.company.id,
        name: uc.company.name,
        code: uc.company.code,
        currency: uc.company.currency,
        logoUrl: uc.company.logoUrl,
        isDefault: uc.isDefault,
      }));

    if (companies.length === 0) {
      return null;
    }

    if (
      requestedCompanyId &&
      !companies.some((c) => c.id === requestedCompanyId)
    ) {
      throw new ForbiddenException('Access denied for requested company');
    }

    const activeCompanyId =
      requestedCompanyId ||
      companies.find((c) => c.isDefault)?.id ||
      companies[0].id;

    const activeRoles = user.roles
      .map((ur) => ur.role)
      .filter((r) => !r.isArchived && r.companyId === activeCompanyId)
      .map((r) => ({
        id: r.id,
        name: r.name,
        permissions: r.permissions.map((rp) => rp.permission.code),
      }));

    const permissions = Array.from(
      new Set(activeRoles.flatMap((r) => r.permissions)),
    );

    const userDto: UserDto = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      activeCompanyId,
      companies: companies.map(({ isDefault: _isDefault, ...c }) => c),
      roles: activeRoles,
    };

    return {
      ...userDto,
      permissions,
    };
  }

  private async issueTokens(
    userId: string,
    email: string,
  ): Promise<AuthTokensDto> {
    const accessSecret =
      process.env.JWT_ACCESS_SECRET || 'change-me-access-secret';
    const refreshSecret =
      process.env.JWT_REFRESH_SECRET || 'change-me-refresh-secret';

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { sub: userId, email, type: 'access' } satisfies JwtPayload,
        { secret: accessSecret, expiresIn: '1h' },
      ),
      this.jwtService.signAsync(
        { sub: userId, email, type: 'refresh' } satisfies JwtPayload,
        { secret: refreshSecret, expiresIn: '7d' },
      ),
    ]);

    return {
      accessToken,
      refreshToken,
      expiresIn: 3600,
    };
  }
}
