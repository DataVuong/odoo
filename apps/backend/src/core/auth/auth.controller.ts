import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Req,
} from '@nestjs/common';
import {
  LoginSchema,
  RefreshTokenSchema,
  type AuthLoginResponse,
  type AuthTokensDto,
  type UserDto,
} from '@erp/shared';
import type { Request } from 'express';
import { Public } from '../rbac/decorators';
import { AuthService } from './auth.service';
import type { AuthenticatedUser } from './auth.types';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  async login(@Body() body: unknown): Promise<AuthLoginResponse> {
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.authService.login(parsed.data.email, parsed.data.password);
  }

  @Public()
  @Post('refresh')
  async refresh(@Body() body: unknown): Promise<AuthTokensDto> {
    const parsed = RefreshTokenSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.authService.refresh(parsed.data.refreshToken);
  }

  @Get('me')
  me(@Req() req: Request & { user: AuthenticatedUser }): UserDto {
    const { permissions: _permissions, ...userDto } = req.user;
    void _permissions;
    return userDto;
  }
}
