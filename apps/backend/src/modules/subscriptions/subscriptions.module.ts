import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsRenewalProcessor } from './subscriptions.processor';
import {
  SUBSCRIPTIONS_RENEWAL_QUEUE,
  SubscriptionsService,
} from './subscriptions.service';

@Module({
  imports: [
    BullModule.registerQueue({
      name: SUBSCRIPTIONS_RENEWAL_QUEUE,
    }),
  ],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, SubscriptionsRenewalProcessor],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
