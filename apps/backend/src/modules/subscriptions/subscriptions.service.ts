import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  BillingInterval,
  CreateSubscriptionInput,
  CreateSubscriptionPlanInput,
  SubscriptionDto,
  SubscriptionKpiDto,
  SubscriptionPlanDto,
  SubscriptionState,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import type { Queue } from 'bullmq';
import { ChatterService } from '../../core/chatter/chatter.service';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { SequenceService } from '../../core/sequences/sequence.service';

export const SUBSCRIPTIONS_RENEWAL_QUEUE = 'subscriptions-renewal';

function addInterval(date: Date, interval: BillingInterval): Date {
  const next = new Date(date.getTime());
  if (interval === 'monthly') next.setUTCMonth(next.getUTCMonth() + 1);
  else if (interval === 'quarterly') next.setUTCMonth(next.getUTCMonth() + 3);
  else next.setUTCFullYear(next.getUTCFullYear() + 1);
  return next;
}

function toMrr(recurringTotal: number, interval: BillingInterval): number {
  if (interval === 'monthly') return recurringTotal;
  if (interval === 'quarterly') return Math.round(recurringTotal / 3);
  return Math.round(recurringTotal / 12);
}

@Injectable()
export class SubscriptionsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly sequences: SequenceService,
    private readonly chatter: ChatterService,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue(SUBSCRIPTIONS_RENEWAL_QUEUE)
    private readonly renewalQueue: Queue,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    await this.renewalQueue
      .add(
        'check-due-renewals',
        {},
        {
          repeat: { pattern: '0 * * * *' },
          jobId: 'subscriptions-renewal-hourly',
        },
      )
      .catch(() => {
        // Ignore when Redis is unavailable at startup
      });
  }

  async listPlans(): Promise<SubscriptionPlanDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.subscriptionPlan.findMany({
      where: { companyId, isArchived: false },
      orderBy: { price: 'asc' },
    });
    return rows.map((p) => ({
      id: p.id,
      companyId: p.companyId,
      name: p.name,
      billingInterval: p.billingInterval as BillingInterval,
      autoRenew: p.autoRenew,
      trialDays: p.trialDays,
      price: p.price,
      description: p.description,
    }));
  }

  async createPlan(
    input: CreateSubscriptionPlanInput,
  ): Promise<SubscriptionPlanDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.subscriptionPlan.create({
      data: {
        companyId,
        name: input.name,
        billingInterval: input.billingInterval,
        autoRenew: input.autoRenew,
        trialDays: input.trialDays,
        price: input.price,
        description: input.description ?? null,
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      billingInterval: row.billingInterval as BillingInterval,
      autoRenew: row.autoRenew,
      trialDays: row.trialDays,
      price: row.price,
      description: row.description,
    };
  }

  async listSubscriptions(filters: {
    state?: string;
    partnerId?: string;
  }): Promise<SubscriptionDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.subscription.findMany({
      where: {
        companyId,
        isArchived: false,
        ...(filters.state ? { state: filters.state } : {}),
        ...(filters.partnerId ? { partnerId: filters.partnerId } : {}),
      },
      include: { plan: true, lines: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.toDto(r));
  }

  async getSubscriptionById(id: string): Promise<SubscriptionDto> {
    const companyId = this.requireCompanyId();
    const row = await this.prisma.subscription.findFirst({
      where: { id, companyId, isArchived: false },
      include: { plan: true, lines: true },
    });
    if (!row) throw new NotFoundException(`Subscription ${id} not found`);
    return this.toDto(row);
  }

  async createSubscription(
    input: CreateSubscriptionInput,
  ): Promise<SubscriptionDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const plan = await this.prisma.subscriptionPlan.findFirst({
      where: { id: input.planId, companyId, isArchived: false },
    });
    if (!plan) {
      throw new NotFoundException(`SubscriptionPlan ${input.planId} not found`);
    }

    await this.prisma.irSequence.upsert({
      where: { companyId_code: { companyId, code: 'subscription.order' } },
      update: {},
      create: {
        companyId,
        code: 'subscription.order',
        name: 'Subscription',
        prefix: 'SUB/{year}/{seq:04d}',
        padding: 4,
      },
    });
    const code = await this.sequences.nextCode('subscription.order', companyId);

    const startDate = input.startDate ? new Date(input.startDate) : new Date();
    const billingStart = new Date(
      startDate.getTime() + plan.trialDays * 86400000,
    );
    const interval = plan.billingInterval as BillingInterval;
    const nextBillingDate = addInterval(billingStart, interval);

    const computedLines = input.lines.map((l) => ({
      productId: l.productId ?? null,
      description: l.description,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      subtotal: Math.round(l.quantity * l.unitPrice),
    }));
    const recurringTotal = computedLines.reduce((s, l) => s + l.subtotal, 0);
    const mrrAmount = toMrr(recurringTotal, interval);

    const created = await this.prisma.subscription.create({
      data: {
        companyId,
        code,
        partnerId: input.partnerId,
        planId: plan.id,
        state: 'draft',
        autoRenew: input.autoRenew ?? plan.autoRenew,
        startDate,
        nextBillingDate,
        recurringTotal,
        mrrAmount,
        customFields: input.customFields as Prisma.InputJsonValue,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
        lines: { create: computedLines },
      },
      include: { plan: true, lines: true },
    });

    return this.toDto(created);
  }

  async activate(id: string): Promise<SubscriptionDto> {
    return this.transitionState(id, ['draft', 'paused'], 'active');
  }

  async pause(id: string): Promise<SubscriptionDto> {
    return this.transitionState(id, ['active'], 'paused');
  }

  async cancel(id: string): Promise<SubscriptionDto> {
    return this.transitionState(id, ['draft', 'active', 'paused'], 'cancelled');
  }

  async processDueRenewals(now = new Date()): Promise<{
    renewedIds: string[];
    expiredIds: string[];
  }> {
    const dueList = await this.prisma.subscription.findMany({
      where: {
        state: 'active',
        isArchived: false,
        nextBillingDate: { lte: now },
      },
      include: { plan: true, lines: true },
    });

    const renewedIds: string[] = [];
    const expiredIds: string[] = [];

    for (const sub of dueList) {
      if (!sub.autoRenew) {
        await this.prisma.subscription.update({
          where: { id: sub.id },
          data: { state: 'expired', endDate: now },
        });
        expiredIds.push(sub.id);
        continue;
      }

      const nextDate = addInterval(
        sub.nextBillingDate,
        sub.plan.billingInterval as BillingInterval,
      );

      await this.prisma.subscription.update({
        where: { id: sub.id },
        data: {
          nextBillingDate: nextDate,
          renewalCount: { increment: 1 },
        },
      });

      this.eventEmitter.emit('subscriptions.invoice.due', {
        subscriptionId: sub.id,
        companyId: sub.companyId,
        code: sub.code,
        partnerId: sub.partnerId,
        amount: sub.recurringTotal,
        billingDate: sub.nextBillingDate.toISOString(),
        nextBillingDate: nextDate.toISOString(),
      });

      renewedIds.push(sub.id);
    }

    return { renewedIds, expiredIds };
  }

  async getKpis(): Promise<SubscriptionKpiDto> {
    const companyId = this.requireCompanyId();
    const subs = await this.prisma.subscription.findMany({
      where: { companyId, isArchived: false },
    });

    const active = subs.filter((s) => s.state === 'active');
    const paused = subs.filter((s) => s.state === 'paused');
    const cancelled = subs.filter(
      (s) => s.state === 'cancelled' || s.state === 'expired',
    );
    const mrr = active.reduce((s, x) => s + x.mrrAmount, 0);
    const totalNonDraft = active.length + paused.length + cancelled.length;
    const churnRate =
      totalNonDraft > 0
        ? Number(((cancelled.length / totalNonDraft) * 100).toFixed(2))
        : 0;
    const renewalRate =
      totalNonDraft > 0
        ? Number((((active.length + paused.length) / totalNonDraft) * 100).toFixed(2))
        : 0;

    return {
      mrr,
      arr: mrr * 12,
      activeCount: active.length,
      pausedCount: paused.length,
      cancelledCount: cancelled.length,
      churnRate,
      renewalRate,
    };
  }

  private async transitionState(
    id: string,
    allowedFrom: SubscriptionState[],
    nextState: SubscriptionState,
  ): Promise<SubscriptionDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const existing = await this.prisma.subscription.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!existing) throw new NotFoundException(`Subscription ${id} not found`);
    if (!allowedFrom.includes(existing.state as SubscriptionState)) {
      throw new BadRequestException(
        `Cannot transition subscription from "${existing.state}" to "${nextState}"`,
      );
    }

    const updated = await this.prisma.subscription.update({
      where: { id },
      data: {
        state: nextState,
        ...(nextState === 'cancelled' ? { endDate: new Date() } : {}),
        updatedBy: userId ?? null,
      },
      include: { plan: true, lines: true },
    });

    if (userId) {
      await this.chatter.trackFieldChanges({
        companyId,
        authorId: userId,
        resModel: 'subscription',
        resId: id,
        before: { state: existing.state },
        after: { state: updated.state },
        trackedFields: ['state'],
      });
    }

    return this.toDto(updated);
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) {
      throw new NotFoundException('Active company context is required');
    }
    return companyId;
  }

  private toDto(row: {
    id: string;
    companyId: string;
    code: string;
    partnerId: string;
    planId: string;
    plan: { name: string; billingInterval: string };
    state: string;
    autoRenew: boolean;
    startDate: Date;
    nextBillingDate: Date;
    endDate: Date | null;
    recurringTotal: number;
    mrrAmount: number;
    renewalCount: number;
    lines: Array<{
      id: string;
      productId: string | null;
      description: string;
      quantity: number;
      unitPrice: number;
      subtotal: number;
    }>;
    createdAt: Date;
    updatedAt: Date;
  }): SubscriptionDto {
    return {
      id: row.id,
      companyId: row.companyId,
      code: row.code,
      partnerId: row.partnerId,
      planId: row.planId,
      planName: row.plan.name,
      billingInterval: row.plan.billingInterval as BillingInterval,
      state: row.state as SubscriptionState,
      autoRenew: row.autoRenew,
      startDate: row.startDate.toISOString(),
      nextBillingDate: row.nextBillingDate.toISOString(),
      endDate: row.endDate ? row.endDate.toISOString() : null,
      recurringTotal: row.recurringTotal,
      mrrAmount: row.mrrAmount,
      renewalCount: row.renewalCount,
      lines: row.lines,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
