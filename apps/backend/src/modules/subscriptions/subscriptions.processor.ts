import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import {
  SUBSCRIPTIONS_RENEWAL_QUEUE,
  SubscriptionsService,
} from './subscriptions.service';

@Processor(SUBSCRIPTIONS_RENEWAL_QUEUE)
export class SubscriptionsRenewalProcessor extends WorkerHost {
  private readonly logger = new Logger(SubscriptionsRenewalProcessor.name);

  constructor(private readonly subscriptionsService: SubscriptionsService) {
    super();
  }

  async process(
    job: Job<{ asOf?: string }>,
  ): Promise<{ renewedIds: string[]; expiredIds: string[] }> {
    const asOf = job.data?.asOf ? new Date(job.data.asOf) : new Date();
    const result = await this.subscriptionsService.processDueRenewals(asOf);
    this.logger.log(
      `Processed subscription renewals: renewed=${result.renewedIds.length}, expired=${result.expiredIds.length}`,
    );
    return result;
  }
}
