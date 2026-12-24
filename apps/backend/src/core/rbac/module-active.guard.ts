import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import { REQUIRED_MODULE_KEY } from './decorators';

@Injectable()
export class ModuleActiveGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const moduleKey = this.reflector.getAllAndOverride<string>(
      REQUIRED_MODULE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!moduleKey) {
      return true;
    }

    const mod = await this.prisma.irModule.findUnique({
      where: { key: moduleKey },
      select: { state: true },
    });

    if (!mod || mod.state !== 'installed') {
      throw new ForbiddenException(
        `Module "${moduleKey}" is not installed or active`,
      );
    }

    return true;
  }
}
