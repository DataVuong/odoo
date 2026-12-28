import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/core/prisma/prisma.service';

describe('Master Data Modules (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accessToken: string;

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

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@erp.local', password: 'Admin@123456' })
      .expect(201);

    accessToken = loginRes.body.tokens.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('Contacts rejects special characters in name/city and letters in taxCode/phone', async () => {
    const badRes = await request(app.getHttpServer())
      .post('/api/v1/contacts')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: '@@#$%@#',
        taxCode: 'abc123@@',
        phone: 'saudjlashdad',
        email: 'not-an-email',
        street: '@@@',
        city: '@@@',
      })
      .expect(400);

    expect(badRes.body.fieldErrors.name).toBeDefined();
    expect(badRes.body.fieldErrors.taxCode).toBeDefined();
    expect(badRes.body.fieldErrors.phone).toBeDefined();
    expect(badRes.body.fieldErrors.email).toBeDefined();
    expect(badRes.body.fieldErrors.street).toBeDefined();
    expect(badRes.body.fieldErrors.city).toBeDefined();
  });

  it('Contacts CRUD + Chatter audit tracking works', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/contacts')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Khách hàng E2E',
        isCompany: true,
        isCustomer: true,
        email: 'e2e@customer.vn',
        addresses: [
          { type: 'invoice', label: 'Trụ sở chính', street: '123 Lê Lợi' },
        ],
      })
      .expect(201);

    const partnerId = createRes.body.id;
    expect(createRes.body.addresses).toHaveLength(1);

    const updateRes = await request(app.getHttpServer())
      .patch(`/api/v1/contacts/${partnerId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Khách hàng E2E Updated' })
      .expect(200);

    expect(updateRes.body.name).toBe('Khách hàng E2E Updated');

    const chatterRes = await request(app.getHttpServer())
      .get(`/api/v1/chatter/res.partner/${partnerId}/messages`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(
      chatterRes.body.some(
        (m: { messageType: string }) => m.messageType === 'system_tracking',
      ),
    ).toBe(true);

    await request(app.getHttpServer())
      .delete(`/api/v1/contacts/${partnerId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    await prisma.mailMessage.deleteMany({ where: { resId: partnerId } });
    await prisma.resPartner.delete({ where: { id: partnerId } });
  });

  it('Products rejects digits and special chars in UoM and Category names', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/products/uoms')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: '123131312' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/products/categories')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Danh mục 123' })
      .expect(400);
  });

  it('Products CRUD with variants and UoMs works', async () => {
    const uomRes = await request(app.getHttpServer())
      .get('/api/v1/products/uoms')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const uomId = uomRes.body[0].id;

    const createRes = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Áo Polo Đồng Phục',
        productType: 'storable',
        uomId,
        listPrice: 250000,
        standardCost: 120000,
        variants: [
          { sku: 'POLO-RED-M', attributes: { color: 'Đỏ', size: 'M' }, priceExtra: 0 },
          { sku: 'POLO-BLU-L', attributes: { color: 'Xanh', size: 'L' }, priceExtra: 15000 },
        ],
      })
      .expect(201);

    const productId = createRes.body.id;
    expect(createRes.body.variants).toHaveLength(2);

    await request(app.getHttpServer())
      .delete(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    await prisma.productTemplate.delete({ where: { id: productId } });
  });

  it('Settings endpoints return seeded taxes, currencies, and sequences', async () => {
    const taxesRes = await request(app.getHttpServer())
      .get('/api/v1/settings/taxes')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(taxesRes.body.length).toBeGreaterThanOrEqual(4);

    const currRes = await request(app.getHttpServer())
      .get('/api/v1/settings/currencies')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(currRes.body.some((c: { code: string }) => c.code === 'VND')).toBe(true);
    expect(currRes.body.some((c: { code: string }) => c.code === 'USD')).toBe(true);

    // Reject unsupported currencies (only VND and USD allowed)
    await request(app.getHttpServer())
      .post('/api/v1/settings/currencies')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ code: 'EUR', name: 'Euro', symbol: '€', rateToBase: 27000 })
      .expect(400);
  });
});
