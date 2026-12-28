import { INestApplication, ValidationPipe } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/core/prisma/prisma.service';

describe('Phase 2 Sales & Revenue Modules (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let eventEmitter: EventEmitter2;
  let accessToken: string;
  let partnerId: string;
  let productId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();

    prisma = moduleFixture.get<PrismaService>(PrismaService);
    eventEmitter = moduleFixture.get<EventEmitter2>(EventEmitter2);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@erp.local', password: 'Admin@123456' })
      .expect(201);

    accessToken = loginRes.body.tokens.accessToken;

    const partnersRes = await request(app.getHttpServer())
      .get('/api/v1/contacts')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    partnerId = partnersRes.body[0].id;

    const productsRes = await request(app.getHttpServer())
      .get('/api/v1/products')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    productId = productsRes.body[0].id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('Prompt 2.1: CRM Opportunity -> Move Stage -> Sales Quotation -> Confirm emits sales.order.confirmed & exports PDF', async () => {
    const stagesRes = await request(app.getHttpServer())
      .get('/api/v1/crm/stages')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const proposalStage = stagesRes.body.find(
      (s: { name: string }) => s.name === 'Đề xuất',
    );
    expect(proposalStage).toBeDefined();

    const leadRes = await request(app.getHttpServer())
      .post('/api/v1/crm/leads')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Triển khai ERP E2E',
        partnerId,
        expectedRevenue: 50000000,
      })
      .expect(201);

    const leadId = leadRes.body.id;

    const movedRes = await request(app.getHttpServer())
      .post(`/api/v1/crm/leads/${leadId}/move-stage`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ stageId: proposalStage.id })
      .expect(201);

    expect(movedRes.body.probability).toBe(60);
    expect(movedRes.body.weightedRevenue).toBe(30000000);

    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/sales/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        partnerId,
        opportunityId: leadId,
        lines: [
          {
            productId,
            description: 'Gói triển khai ERP',
            quantity: 2,
            unitPrice: 10000000,
            discountPercent: 10,
            taxRate: 10,
          },
        ],
      })
      .expect(201);

    const orderId = orderRes.body.id;
    expect(orderRes.body.amountUntaxed).toBe(18000000);
    expect(orderRes.body.amountTax).toBe(1800000);
    expect(orderRes.body.amountTotal).toBe(19800000);

    const emittedEvents: unknown[] = [];
    const listener = (payload: unknown) => emittedEvents.push(payload);
    eventEmitter.on('sales.order.confirmed', listener);

    const confirmRes = await request(app.getHttpServer())
      .post(`/api/v1/sales/orders/${orderId}/confirm`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(201);

    eventEmitter.off('sales.order.confirmed', listener);
    expect(confirmRes.body.state).toBe('sale');
    expect(emittedEvents).toHaveLength(1);

    // Public Customer Portal preview + PDF export
    const portalRes = await request(app.getHttpServer())
      .get(`/api/v1/sales/portal/${orderRes.body.portalToken}`)
      .expect(200);
    expect(portalRes.body.code).toBe(orderRes.body.code);

    const pdfRes = await request(app.getHttpServer())
      .get(`/api/v1/sales/orders/${orderId}/pdf`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    // Cleanup
    await prisma.saleOrder.delete({ where: { id: orderId } });
    await prisma.crmLead.delete({ where: { id: leadId } });
  });

  it('Prompt 2.2: POS open session -> split payment order + idempotency -> emits pos.order.paid -> close session calculates exact cash', async () => {
    const configsRes = await request(app.getHttpServer())
      .get('/api/v1/pos/configs')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    const shopConfig = configsRes.body[0];

    const methodsRes = await request(app.getHttpServer())
      .get('/api/v1/pos/payment-methods')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    const cashMethod = methodsRes.body.find((m: { isCash: boolean }) => m.isCash);
    const qrMethod = methodsRes.body.find((m: { type: string }) => m.type === 'bank_qr');

    const sessionRes = await request(app.getHttpServer())
      .post('/api/v1/pos/sessions/open')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ configId: shopConfig.id, openingCash: 1000000 })
      .expect(201);

    const sessionId = sessionRes.body.id;

    const posEvents: unknown[] = [];
    const listener = (payload: unknown) => posEvents.push(payload);
    eventEmitter.on('pos.order.paid', listener);

    const clientOrderRef = `OFFLINE-${Date.now()}`;
    const orderPayload = {
      sessionId,
      clientOrderRef,
      lines: [
        {
          productId,
          name: 'Cà phê sữa đá',
          quantity: 2,
          unitPrice: 50000,
          discountPercent: 0,
          taxRate: 10,
        },
      ],
      // Total = 110,000 -> pay 60,000 cash + 60,000 QR = 120,000 -> change 10,000
      payments: [
        { paymentMethodId: cashMethod.id, amount: 60000 },
        { paymentMethodId: qrMethod.id, amount: 60000 },
      ],
      sendToKitchen: true,
    };

    const posOrderRes = await request(app.getHttpServer())
      .post('/api/v1/pos/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(orderPayload)
      .expect(201);

    // Retry with same clientOrderRef -> idempotent, returns same order id
    const retryRes = await request(app.getHttpServer())
      .post('/api/v1/pos/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(orderPayload)
      .expect(201);

    eventEmitter.off('pos.order.paid', listener);
    expect(posOrderRes.body.amountTotal).toBe(110000);
    expect(posOrderRes.body.amountReturn).toBe(10000);
    expect(retryRes.body.id).toBe(posOrderRes.body.id);
    expect(posEvents).toHaveLength(1);

    // Close session: expectedCash = 1,000,000 + 60,000 (cash) - 10,000 (change) = 1,050,000
    const closeRes = await request(app.getHttpServer())
      .post(`/api/v1/pos/sessions/${sessionId}/close`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ closingCash: 1050000 })
      .expect(201);

    expect(closeRes.body.state).toBe('closed');
    expect(closeRes.body.expectedCash).toBe(1050000);
    expect(closeRes.body.cashDifference).toBe(0);

    // Cleanup
    await prisma.posOrder.delete({ where: { id: posOrderRes.body.id } });
    await prisma.posSession.delete({ where: { id: sessionId } });
  });

  it('Prompt 2.3: Subscriptions KPI + renewal job AND Rental conflict detection + late fee calculation', async () => {
    // ---- Subscriptions ----
    const plansRes = await request(app.getHttpServer())
      .get('/api/v1/subscriptions/plans')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    const monthlyPlan = plansRes.body.find(
      (p: { billingInterval: string }) => p.billingInterval === 'monthly',
    );

    const subRes = await request(app.getHttpServer())
      .post('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        partnerId,
        planId: monthlyPlan.id,
        lines: [{ productId, description: 'ERP Cloud Monthly', quantity: 1, unitPrice: 1500000 }],
      })
      .expect(201);

    const subId = subRes.body.id;

    await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${subId}/activate`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(201);

    const kpiRes = await request(app.getHttpServer())
      .get('/api/v1/subscriptions/kpis')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(kpiRes.body.mrr).toBeGreaterThanOrEqual(1500000);
    expect(kpiRes.body.arr).toBe(kpiRes.body.mrr * 12);

    const renewalEvents: unknown[] = [];
    const subListener = (payload: unknown) => renewalEvents.push(payload);
    eventEmitter.on('subscriptions.invoice.due', subListener);

    const futureDate = new Date(Date.now() + 45 * 86400000).toISOString();
    const renewRes = await request(app.getHttpServer())
      .post('/api/v1/subscriptions/run-renewals')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ asOf: futureDate })
      .expect(201);

    eventEmitter.off('subscriptions.invoice.due', subListener);
    expect(renewRes.body.renewedIds).toContain(subId);
    expect(renewalEvents.length).toBeGreaterThanOrEqual(1);

    await prisma.subscription.delete({ where: { id: subId } });

    // ---- Rental ----
    const start1 = new Date('2027-01-10T08:00:00Z').toISOString();
    const end1 = new Date('2027-01-12T08:00:00Z').toISOString();

    const r1Res = await request(app.getHttpServer())
      .post('/api/v1/rental/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        partnerId,
        depositAmount: 500000,
        lines: [
          {
            productId,
            description: 'Máy chiếu 4K',
            quantity: 1,
            startDate: start1,
            endDate: end1,
            pricingUnit: 'day',
            unitPrice: 300000,
            lateFeePerDay: 100000,
          },
        ],
      })
      .expect(201);

    const r1Id = r1Res.body.id;

    await request(app.getHttpServer())
      .post(`/api/v1/rental/orders/${r1Id}/confirm`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(201);

    // Overlapping rental order for the same product -> must reject with 409 Conflict
    const r2Res = await request(app.getHttpServer())
      .post('/api/v1/rental/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        partnerId,
        lines: [
          {
            productId,
            description: 'Máy chiếu 4K (trùng lịch)',
            quantity: 1,
            startDate: new Date('2027-01-11T08:00:00Z').toISOString(),
            endDate: new Date('2027-01-13T08:00:00Z').toISOString(),
            pricingUnit: 'day',
            unitPrice: 300000,
            lateFeePerDay: 100000,
          },
        ],
      })
      .expect(201);

    const r2Id = r2Res.body.id;

    await request(app.getHttpServer())
      .post(`/api/v1/rental/orders/${r2Id}/confirm`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(409);

    // Pickup r1 and return 3 days late -> lateFeeAmount = 3 * 100,000 = 300,000
    await request(app.getHttpServer())
      .post(`/api/v1/rental/orders/${r1Id}/pickup`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(201);

    const returnRes = await request(app.getHttpServer())
      .post(`/api/v1/rental/orders/${r1Id}/return`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        actualReturnDate: new Date('2027-01-15T08:00:00Z').toISOString(),
        returnCondition: 'Good - minor scratch',
      })
      .expect(201);

    expect(returnRes.body.state).toBe('returned');
    expect(returnRes.body.lateFeeAmount).toBe(300000);

    // Cleanup
    await prisma.rentalOrder.deleteMany({ where: { id: { in: [r1Id, r2Id] } } });
  });
});
