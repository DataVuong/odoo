import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
    } catch {
      // Allow service startup so healthcheck can report degraded status when DB is down.
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
