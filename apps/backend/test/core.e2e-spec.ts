import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { COMPANY_HEADER_DISPLAY } from '@erp/shared';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/core/prisma/prisma.service';

describe('Core Backend (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accessToken: string;
  let refreshToken: string;
  let userId: string;
  let primaryCompanyId: string;
  let secondaryCompanyId: string;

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
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /api/v1/auth/login authenticates seeded admin and returns companies', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@erp.local', password: 'Admin@123456' })
      .expect(201);

    accessToken = res.body.tokens.accessToken;
    refreshToken = res.body.tokens.refreshToken;
    userId = res.body.user.id;
    primaryCompanyId = res.body.user.activeCompanyId;

    expect(res.body.user.email).toBe('admin@erp.local');
    expect(res.body.user.companies.length).toBeGreaterThanOrEqual(2);
    secondaryCompanyId = res.body.user.companies.find(
      (c: { id: string }) => c.id !== primaryCompanyId,
    ).id;
  });

  it('GET /api/v1/auth/me supports switching company via X-Company-Id', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .set(COMPANY_HEADER_DISPLAY, secondaryCompanyId)
      .expect(200);

    expect(res.body.activeCompanyId).toBe(secondaryCompanyId);
  });

  it('POST /api/v1/auth/refresh issues a fresh token pair', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken })
      .expect(201);

    expect(res.body.accessToken).toBeDefined();
    expect(res.body.refreshToken).toBeDefined();
  });

  it('RBAC and Module Registry install/uninstall dependency checks work end-to-end', async () => {
    await prisma.irModule.upsert({
      where: { key: 'e2e_base' },
      update: { state: 'uninstalled', depends: [] },
      create: {
        key: 'e2e_base',
        name: 'E2E Base',
        category: 'Core & Master Data',
        version: '1.0.0',
        icon: 'box',
        summary: 'Base test module',
        depends: [],
        state: 'uninstalled',
      },
    });

    await prisma.irModule.upsert({
      where: { key: 'e2e_child' },
      update: { state: 'uninstalled', depends: ['e2e_base'] },
      create: {
        key: 'e2e_child',
        name: 'E2E Child',
        category: 'Sales & Revenue',
        version: '1.0.0',
        icon: 'layers',
        summary: 'Child test module',
        depends: ['e2e_base'],
        state: 'uninstalled',
      },
    });

    await request(app.getHttpServer())
      .get('/api/v1/apps')
      .expect(401);

    const installRes = await request(app.getHttpServer())
      .post('/api/v1/apps/e2e_child/install')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(201);

    expect(installRes.body.affectedModules).toEqual(['e2e_base', 'e2e_child']);

    await request(app.getHttpServer())
      .post('/api/v1/apps/e2e_base/uninstall')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(409);

    await request(app.getHttpServer())
      .post('/api/v1/apps/e2e_child/uninstall')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/apps/e2e_base/uninstall')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(201);

    await prisma.irModule.deleteMany({
      where: { key: { in: ['e2e_base', 'e2e_child'] } },
    });
  });

  it('Chatter messages and activities work for any resModel + resId', async () => {
    const resId = '11111111-1111-4111-8111-111111111111';

    const msgRes = await request(app.getHttpServer())
      .post('/api/v1/chatter/messages')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        resModel: 'res.partner',
        resId,
        messageType: 'internal_note',
        body: 'E2E internal note',
      })
      .expect(201);

    expect(msgRes.body.body).toBe('E2E internal note');

    const actRes = await request(app.getHttpServer())
      .post('/api/v1/chatter/activities')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        resModel: 'res.partner',
        resId,
        activityType: 'call',
        summary: 'Follow up call',
        dueDate: new Date().toISOString(),
        assigneeId: userId,
      })
      .expect(201);

    expect(actRes.body.state).toBe('planned');

    await request(app.getHttpServer())
      .patch(`/api/v1/chatter/activities/${actRes.body.id}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ state: 'done' })
      .expect(200);

    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/chatter/res.partner/${resId}/messages`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(listRes.body.length).toBeGreaterThanOrEqual(1);

    await prisma.mailActivity.deleteMany({ where: { resId } });
    await prisma.mailMessage.deleteMany({ where: { resId } });
  });
});
