import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { COMPANY_HEADER } from '@erp/shared';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthService } from './auth.service';
import type { AuthenticatedUser, JwtPayload } from './auth.types';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly authService: AuthService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_ACCESS_SECRET || 'change-me-access-secret',
      passReqToCallback: true,
    });
  }

  async validate(
    req: Request,
    payload: JwtPayload,
  ): Promise<AuthenticatedUser> {
    if (payload.type !== 'access') {
      throw new UnauthorizedException('Invalid token type');
    }

    const headerCompanyId = req.headers[COMPANY_HEADER];
    const requestedCompanyId = Array.isArray(headerCompanyId)
      ? headerCompanyId[0]
      : headerCompanyId;

    const user = await this.authService.loadUserForContext(
      payload.sub,
      requestedCompanyId,
    );

    if (!user) {
      throw new UnauthorizedException('User not found or inactive');
    }

    if (
      requestedCompanyId &&
      !user.companies.some((c) => c.id === requestedCompanyId)
    ) {
      throw new ForbiddenException('Access denied for requested company');
    }

    return user;
  }
}
