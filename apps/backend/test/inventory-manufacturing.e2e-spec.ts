import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Phase 4: Inventory & Manufacturing (e2e)', () => {
  let app: INestApplication;
  let accessToken: string;
  let companyId: string;
  let partnerId: string;
  let uomId: string;

  const authHeaders = () => ({
    Authorization: `Bearer ${accessToken}`,
    'X-Company-Id': companyId,
  });

  const createTestProduct = async (name: string, cost = 100000) => {
    const sku = `E2E${Date.now()}${Math.floor(Math.random() * 1000)}`;
    const res = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set(authHeaders())
      .send({
        name,
        productType: 'storable',
        uomId,
        listPrice: cost * 1.5,
        standardCost: cost,
        sku,
      })
      .expect(201);
    return res.body;
  };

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

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@erp.local', password: 'Admin@123456' })
      .expect(201);

    accessToken = loginRes.body.tokens.accessToken;
    companyId = loginRes.body.user.activeCompanyId;

    for (const key of [
      'inventory',
      'purchase',
      'manufacturing',
      'shop_floor',
      'plm',
      'quality',
      'maintenance',
    ]) {
      await request(app.getHttpServer())
        .post(`/api/v1/apps/${key}/install`)
        .set(authHeaders());
    }

    const [partnersRes, uomsRes] = await Promise.all([
      request(app.getHttpServer())
        .get('/api/v1/contacts')
        .set(authHeaders())
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/products/uoms')
        .set(authHeaders())
        .expect(200),
    ]);
    partnerId = partnersRes.body[0].id;
    uomId = uomsRes.body[0].id;
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  it('runs PO -> Receive Stock (Quant++) -> 3-Way Match -> Confirm SO -> Auto Delivery -> Ship (Quant--)', async () => {
    const prod = await createTestProduct('San pham Kho E2E', 200000);

    // 1. Create & Confirm Purchase Order (auto-creates IN picking)
    const poRes = await request(app.getHttpServer())
      .post('/api/v1/purchase/orders')
      .set(authHeaders())
      .send({
        partnerId,
        lines: [
          {
            productId: prod.id,
            description: prod.name,
            quantity: 10,
            unitPrice: 200000,
            taxRate: 10,
          },
        ],
      })
      .expect(201);

    const confirmRes = await request(app.getHttpServer())
      .post(`/api/v1/purchase/orders/${poRes.body.id}/confirm`)
      .set(authHeaders())
      .expect(201);
    const inPickingId = confirmRes.body.picking.id;
    const inMoveId = confirmRes.body.picking.moves[0].id;

    // 2. Validate IN picking with Lot name -> Quant increases to 10
    await request(app.getHttpServer())
      .post(`/api/v1/inventory/pickings/${inPickingId}/validate`)
      .set(authHeaders())
      .send({
        moveUpdates: [
          { moveId: inMoveId, doneQty: 10, lotName: `LOT-E2E-${Date.now()}` },
        ],
      })
      .expect(201);

    // 3. Create Vendor Bill & verify 3-way matching == matched
    await request(app.getHttpServer())
      .post(`/api/v1/purchase/orders/${poRes.body.id}/create-bill`)
      .set(authHeaders())
      .expect(201);

    const matchRes = await request(app.getHttpServer())
      .get(`/api/v1/purchase/orders/${poRes.body.id}/three-way-match`)
      .set(authHeaders())
      .expect(200);
    expect(matchRes.body.overallStatus).toBe('matched');
    expect(matchRes.body.lines[0].receivedQty).toBe(10);
    expect(matchRes.body.lines[0].billedQty).toBe(10);

    // 4. Create & Confirm Sales Order for 4 units -> Auto OUT picking created via EventEmitter
    const soRes = await request(app.getHttpServer())
      .post('/api/v1/sales/orders')
      .set(authHeaders())
      .send({
        partnerId,
        lines: [
          {
            productId: prod.id,
            description: prod.name,
            quantity: 4,
            unitPrice: 300000,
            discountPercent: 0,
            taxRate: 10,
          },
        ],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/sales/orders/${soRes.body.id}/confirm`)
      .set(authHeaders())
      .expect(201);

    // Wait briefly for async @OnEvent listener
    await new Promise((r) => setTimeout(r, 400));

    const outPickings = await request(app.getHttpServer())
      .get(`/api/v1/inventory/pickings?sourceModel=sale.order&sourceId=${soRes.body.id}`)
      .set(authHeaders())
      .expect(200);
    expect(outPickings.body.length).toBeGreaterThanOrEqual(1);

    await request(app.getHttpServer())
      .post(`/api/v1/inventory/pickings/${outPickings.body[0].id}/validate`)
      .set(authHeaders())
      .send({})
      .expect(201);

    // 5. Verify final on-hand stock = 10 - 4 = 6
    const quantsRes = await request(app.getHttpServer())
      .get(`/api/v1/inventory/quants?productId=${prod.id}`)
      .set(authHeaders())
      .expect(200);
    const totalOnHand = quantsRes.body.reduce(
      (s: number, q: { quantity: number }) => s + q.quantity,
      0,
    );
    expect(totalOnHand).toBe(6);
  });

  it('runs BOM -> MO -> Shop Floor Workorder completion and updates raw + finished StockQuant', async () => {
    const rawProd = await createTestProduct('Nguyen lieu E2E', 50000);
    const finProd = await createTestProduct('Thanh pham E2E', 200000);

    // Seed initial raw stock = 20 via adjustment
    const locsRes = await request(app.getHttpServer())
      .get('/api/v1/inventory/locations')
      .set(authHeaders())
      .expect(200);
    const internalLoc = locsRes.body.find(
      (l: { usage: string }) => l.usage === 'internal',
    );

    await request(app.getHttpServer())
      .post('/api/v1/inventory/adjustments')
      .set(authHeaders())
      .send({
        productId: rawProd.id,
        locationId: internalLoc.id,
        countedQty: 20,
      })
      .expect(201);

    const wcsRes = await request(app.getHttpServer())
      .get('/api/v1/manufacturing/workcenters')
      .set(authHeaders())
      .expect(200);
    const wcId = wcsRes.body[0].id;

    // Create BOM: 1 finished = 3 raw
    const bomRes = await request(app.getHttpServer())
      .post('/api/v1/manufacturing/boms')
      .set(authHeaders())
      .send({
        productId: finProd.id,
        productQty: 1,
        lines: [
          {
            componentProductId: rawProd.id,
            componentName: rawProd.name,
            quantity: 3,
          },
        ],
        operations: [
          {
            workcenterId: wcId,
            name: 'Lap rap E2E',
            sequence: 10,
            durationMinutes: 30,
          },
        ],
      })
      .expect(201);

    // Create & Confirm MO for 2 finished units (should consume 6 raw)
    const moRes = await request(app.getHttpServer())
      .post('/api/v1/manufacturing/orders')
      .set(authHeaders())
      .send({ bomId: bomRes.body.id, qtyToProduce: 2 })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/manufacturing/orders/${moRes.body.id}/confirm`)
      .set(authHeaders())
      .expect(201);

    const woId = moRes.body.workorders[0].id;
    await request(app.getHttpServer())
      .post(`/api/v1/shop-floor/workorders/${woId}/start`)
      .set(authHeaders())
      .expect(201);

    const doneWo = await request(app.getHttpServer())
      .post(`/api/v1/shop-floor/workorders/${woId}/complete`)
      .set(authHeaders())
      .send({ qtyProduced: 2, qtyScrap: 0 })
      .expect(201);
    expect(doneWo.body.productionCompleted).toBe(true);

    // Verify raw stock = 20 - 6 = 14, finished stock = 2
    const [rawQuants, finQuants] = await Promise.all([
      request(app.getHttpServer())
        .get(`/api/v1/inventory/quants?productId=${rawProd.id}`)
        .set(authHeaders())
        .expect(200),
      request(app.getHttpServer())
        .get(`/api/v1/inventory/quants?productId=${finProd.id}`)
        .set(authHeaders())
        .expect(200),
    ]);
    expect(rawQuants.body[0].quantity).toBe(14);
    expect(finQuants.body[0].quantity).toBe(2);
  });

  it('applies PLM ECO to bump BOM version, blocks picking on pending Quality Check, and schedules Maintenance', async () => {
    const compA = await createTestProduct('Linh kien PLM E2E', 30000);
    const finB = await createTestProduct('San pham PLM E2E', 120000);

    // 1. PLM ECO bumps BOM v1 -> v2
    const bomRes = await request(app.getHttpServer())
      .post('/api/v1/manufacturing/boms')
      .set(authHeaders())
      .send({
        productId: finB.id,
        productQty: 1,
        lines: [
          { componentProductId: compA.id, componentName: compA.name, quantity: 2 },
        ],
      })
      .expect(201);

    const ecoRes = await request(app.getHttpServer())
      .post('/api/v1/plm/ecos')
      .set(authHeaders())
      .send({
        name: 'ECO Tang dinh muc E2E',
        bomId: bomRes.body.id,
        proposedChanges: [
          {
            action: 'update',
            componentProductId: compA.id,
            componentName: compA.name,
            oldQty: 2,
            newQty: 4,
          },
        ],
      })
      .expect(201);

    const appliedRes = await request(app.getHttpServer())
      .post(`/api/v1/plm/ecos/${ecoRes.body.id}/apply`)
      .set(authHeaders())
      .expect(201);
    expect(appliedRes.body.newBomVersion).toBe(2);

    // 2. Quality Gate blocks incoming picking until QC is evaluated (and failed QC spawns QualityAlert)
    await request(app.getHttpServer())
      .post('/api/v1/quality/points')
      .set(authHeaders())
      .send({
        name: 'QC Do kich thuoc E2E',
        triggerOperation: 'picking_in',
        productId: compA.id,
        checkType: 'measure',
        normMin: 10,
        normMax: 20,
        normUnit: 'mm',
      })
      .expect(201);

    const pickRes = await request(app.getHttpServer())
      .post('/api/v1/inventory/pickings')
      .set(authHeaders())
      .send({
        pickingType: 'IN',
        moves: [
          {
            productId: compA.id,
            description: compA.name,
            demandQty: 5,
            unitCost: 30000,
          },
        ],
      })
      .expect(201);
    expect(pickRes.body.pendingQualityChecks).toBeGreaterThanOrEqual(1);

    // Must be blocked with 400 while QC is pending
    await request(app.getHttpServer())
      .post(`/api/v1/inventory/pickings/${pickRes.body.id}/validate`)
      .set(authHeaders())
      .send({})
      .expect(400);

    // Evaluate QC with out-of-range value 25 -> fails & spawns QualityAlert
    const checksRes = await request(app.getHttpServer())
      .get(`/api/v1/quality/checks?pickingId=${pickRes.body.id}`)
      .set(authHeaders())
      .expect(200);
    const evalRes = await request(app.getHttpServer())
      .post(`/api/v1/quality/checks/${checksRes.body[0].id}/evaluate`)
      .set(authHeaders())
      .send({ measuredValue: 25, note: 'Vuot nguong 20mm' })
      .expect(201);
    expect(evalRes.body.check.state).toBe('fail');
    expect(evalRes.body.alert).toBeTruthy();

    // Now picking validation succeeds because no pending QC remains
    await request(app.getHttpServer())
      .post(`/api/v1/inventory/pickings/${pickRes.body.id}/validate`)
      .set(authHeaders())
      .send({})
      .expect(201);

    // 3. Maintenance preventive scheduling & stats
    const eqRes = await request(app.getHttpServer())
      .post('/api/v1/maintenance/equipments')
      .set(authHeaders())
      .send({
        code: `EQ-E2E-${Date.now()}`,
        name: 'May bao duong E2E',
        preventiveIntervalDays: 30,
      })
      .expect(201);

    const schedRes = await request(app.getHttpServer())
      .post('/api/v1/maintenance/schedule-preventive')
      .set(authHeaders())
      .expect(201);
    expect(schedRes.body.createdCount).toBeGreaterThanOrEqual(1);

    const statsRes = await request(app.getHttpServer())
      .get('/api/v1/maintenance/stats')
      .set(authHeaders())
      .expect(200);
    expect(statsRes.body.totalEquipments).toBeGreaterThanOrEqual(1);
    expect(eqRes.body.id).toBeTruthy();
  });
});
