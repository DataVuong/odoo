import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreateSubscriptionPlanSchema,
  CreateSubscriptionSchema,
  type SubscriptionDto,
  type SubscriptionKpiDto,
  type SubscriptionPlanDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { SubscriptionsService } from './subscriptions.service';

@RequireModule('subscriptions')
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get('plans')
  @RequirePermission('subscriptions.subscription.read')
  listPlans(): Promise<SubscriptionPlanDto[]> {
    return this.subscriptionsService.listPlans();
  }

  @Post('plans')
  @RequirePermission('subscriptions.subscription.write')
  createPlan(@Body() body: unknown): Promise<SubscriptionPlanDto> {
    const parsed = CreateSubscriptionPlanSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.subscriptionsService.createPlan(parsed.data);
  }

  @Get('kpis')
  @RequirePermission('subscriptions.subscription.read')
  getKpis(): Promise<SubscriptionKpiDto> {
    return this.subscriptionsService.getKpis();
  }

  @Get()
  @RequirePermission('subscriptions.subscription.read')
  list(
    @Query('state') state?: string,
    @Query('partnerId') partnerId?: string,
  ): Promise<SubscriptionDto[]> {
    return this.subscriptionsService.listSubscriptions({ state, partnerId });
  }

  @Get(':id')
  @RequirePermission('subscriptions.subscription.read')
  getById(@Param('id') id: string): Promise<SubscriptionDto> {
    return this.subscriptionsService.getSubscriptionById(id);
  }

  @Post()
  @RequirePermission('subscriptions.subscription.create')
  create(@Body() body: unknown): Promise<SubscriptionDto> {
    const parsed = CreateSubscriptionSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.subscriptionsService.createSubscription(parsed.data);
  }

  @Post(':id/activate')
  @RequirePermission('subscriptions.subscription.write')
  activate(@Param('id') id: string): Promise<SubscriptionDto> {
    return this.subscriptionsService.activate(id);
  }

  @Post(':id/pause')
  @RequirePermission('subscriptions.subscription.write')
  pause(@Param('id') id: string): Promise<SubscriptionDto> {
    return this.subscriptionsService.pause(id);
  }

  @Post(':id/cancel')
  @RequirePermission('subscriptions.subscription.write')
  cancel(@Param('id') id: string): Promise<SubscriptionDto> {
    return this.subscriptionsService.cancel(id);
  }

  @Post('run-renewals')
  @RequirePermission('subscriptions.subscription.write')
  runRenewals(
    @Body() body?: { asOf?: string },
  ): Promise<{ renewedIds: string[]; expiredIds: string[] }> {
    return this.subscriptionsService.processDueRenewals(
      body?.asOf ? new Date(body.asOf) : new Date(),
    );
  }
}
