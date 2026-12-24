import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrapWorker(): Promise<void> {
  const logger = new Logger('BullMQWorker');
  await NestFactory.createApplicationContext(AppModule);
  logger.log('ERP BullMQ Worker context initialized');
}

void bootstrapWorker();
