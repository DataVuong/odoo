import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Phase 3: Finance & Accounting (e2e)', () => {
  let app: INestApplication;
  let accessToken: string;
  let companyId: string;
  let partnerId: string;
  let productId: string;

  const authHeaders = () => ({
    Authorization: `Bearer ${accessToken}`,
    'X-Company-Id': companyId,
  });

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

    // Ensure all Phase 3 modules are installed
    for (const key of [
      'accounting',
      'invoicing',
      'expenses',
      'documents',
      'sign',
      'spreadsheet',
      'equity',
      'esg',
    ]) {
      await request(app.getHttpServer())
        .post(`/api/v1/apps/${key}/install`)
        .set(authHeaders());
    }

    const partnersRes = await request(app.getHttpServer())
      .get('/api/v1/contacts')
      .set(authHeaders())
      .expect(200);
    partnerId = partnersRes.body[0].id;

    const productsRes = await request(app.getHttpServer())
      .get('/api/v1/products')
      .set(authHeaders())
      .expect(200);
    productId = productsRes.body[0].id;
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  it('enforces double-entry balance (Debit = Credit), locks posted entries, and supports reversal', async () => {
    const [accRes, jnlRes] = await Promise.all([
      request(app.getHttpServer())
        .get('/api/v1/accounting/accounts')
        .set(authHeaders())
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/accounting/journals')
        .set(authHeaders())
        .expect(200),
    ]);

    const acc111 = accRes.body.find((a: { code: string }) => a.code === '111');
    const acc642 = accRes.body.find((a: { code: string }) => a.code === '642');
    const miscJournal = jnlRes.body.find(
      (j: { journalType: string }) => j.journalType === 'general',
    );

    // 1. Unbalanced entry must be rejected on post
    const unbalancedRes = await request(app.getHttpServer())
      .post('/api/v1/accounting/moves')
      .set(authHeaders())
      .send({
        journalId: miscJournal.id,
        ref: 'E2E-UNBALANCED',
        lines: [
          { accountId: acc642.id, name: 'Test debit', debit: 100000, credit: 0 },
          { accountId: acc111.id, name: 'Test credit', debit: 0, credit: 90000 },
        ],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/accounting/moves/${unbalancedRes.body.id}/post`)
      .set(authHeaders())
      .expect(400);

    // 2. Fix balance, post, verify locked for edit/delete, then reverse
    await request(app.getHttpServer())
      .patch(`/api/v1/accounting/moves/${unbalancedRes.body.id}`)
      .set(authHeaders())
      .send({
        lines: [
          { accountId: acc642.id, name: 'Test debit', debit: 100000, credit: 0 },
          { accountId: acc111.id, name: 'Test credit', debit: 0, credit: 100000 },
        ],
      })
      .expect(200);

    const postedRes = await request(app.getHttpServer())
      .post(`/api/v1/accounting/moves/${unbalancedRes.body.id}/post`)
      .set(authHeaders())
      .expect(201);
    expect(postedRes.body.state).toBe('posted');

    // Locked against edit & delete
    await request(app.getHttpServer())
      .patch(`/api/v1/accounting/moves/${unbalancedRes.body.id}`)
      .set(authHeaders())
      .send({ ref: 'ILLEGAL-EDIT' })
      .expect(400);

    await request(app.getHttpServer())
      .delete(`/api/v1/accounting/moves/${unbalancedRes.body.id}`)
      .set(authHeaders())
      .expect(400);

    // Reverse posted move
    const revRes = await request(app.getHttpServer())
      .post(`/api/v1/accounting/moves/${unbalancedRes.body.id}/reverse`)
      .set(authHeaders())
      .expect(201);
    expect(revRes.body.state).toBe('posted');
    expect(revRes.body.reversalOfId).toBe(unbalancedRes.body.id);
  });

  it('runs Sales Order -> Invoice -> Post -> Partial & Full Payment -> P&L & Balance Sheet', async () => {
    const pnlBefore = await request(app.getHttpServer())
      .get('/api/v1/accounting/reports/pnl')
      .set(authHeaders())
      .expect(200);

    // Create & confirm Sales Order
    const soRes = await request(app.getHttpServer())
      .post('/api/v1/sales/orders')
      .set(authHeaders())
      .send({
        partnerId,
        lines: [
          {
            productId,
            description: 'E2E Financial Flow Product',
            quantity: 2,
            unitPrice: 500000,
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

    // Create Invoice from SO
    const invRes = await request(app.getHttpServer())
      .post(`/api/v1/invoicing/from-sale-order/${soRes.body.id}`)
      .set(authHeaders())
      .expect(201);
    expect(invRes.body.amountUntaxed).toBe(1000000);
    expect(invRes.body.amountTax).toBe(100000);
    expect(invRes.body.amountTotal).toBe(1100000);

    // Post Invoice
    await request(app.getHttpServer())
      .post(`/api/v1/invoicing/moves/${invRes.body.id}/post`)
      .set(authHeaders())
      .expect(201);

    // Partial Payment 1: 400,000
    const pay1Res = await request(app.getHttpServer())
      .post(`/api/v1/invoicing/moves/${invRes.body.id}/payments`)
      .set(authHeaders())
      .send({ amount: 400000, ref: 'E2E-PAY-1' })
      .expect(201);
    expect(pay1Res.body.invoice.paymentState).toBe('partial');
    expect(pay1Res.body.invoice.amountResidual).toBe(700000);

    // Full Payment 2: 700,000
    const pay2Res = await request(app.getHttpServer())
      .post(`/api/v1/invoicing/moves/${invRes.body.id}/payments`)
      .set(authHeaders())
      .send({ amount: 700000, ref: 'E2E-PAY-2' })
      .expect(201);
    expect(pay2Res.body.invoice.paymentState).toBe('paid');
    expect(pay2Res.body.invoice.amountResidual).toBe(0);

    // Verify P&L income increased by exactly 1,000,000 (untaxed revenue)
    const pnlAfter = await request(app.getHttpServer())
      .get('/api/v1/accounting/reports/pnl')
      .set(authHeaders())
      .expect(200);
    expect(pnlAfter.body.totalIncome - pnlBefore.body.totalIncome).toBe(1000000);

    // Verify Balance Sheet balances: Assets == Liabilities + Equity (+ currentEarnings)
    const bsRes = await request(app.getHttpServer())
      .get('/api/v1/accounting/reports/balance-sheet')
      .set(authHeaders())
      .expect(200);
    expect(
      Math.abs(bsRes.body.totalAssets - bsRes.body.totalLiabilitiesAndEquity),
    ).toBeLessThan(1);
  });

  it('approves and posts Expense Sheet to Accounting, then reimburses', async () => {
    const expRes = await request(app.getHttpServer())
      .post('/api/v1/expenses')
      .set(authHeaders())
      .send({
        name: 'E2E Taxi công tác',
        category: 'Công tác phí',
        amount: 250000,
        paidBy: 'employee',
      })
      .expect(201);

    const sheetRes = await request(app.getHttpServer())
      .post('/api/v1/expenses/sheets')
      .set(authHeaders())
      .send({
        name: 'E2E Bảng kê chi phí',
        expenseIds: [expRes.body.id],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/expenses/sheets/${sheetRes.body.id}/submit`)
      .set(authHeaders())
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/expenses/sheets/${sheetRes.body.id}/approve`)
      .set(authHeaders())
      .expect(201);

    const postedSheet = await request(app.getHttpServer())
      .post(`/api/v1/expenses/sheets/${sheetRes.body.id}/post`)
      .set(authHeaders())
      .expect(201);
    expect(postedSheet.body.state).toBe('posted');
    expect(postedSheet.body.accountingMoveId).toBeTruthy();

    const paidSheet = await request(app.getHttpServer())
      .post(`/api/v1/expenses/sheets/${sheetRes.body.id}/pay`)
      .set(authHeaders())
      .expect(201);
    expect(paidSheet.body.state).toBe('paid');
  });

  it('uploads document, creates share link, and signs PDF with SHA-256 saved back to documents', async () => {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595, 842]);
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    page.drawText('E2E Test Contract Document', { x: 50, y: 750, size: 16, font });
    const pdfBase64 = Buffer.from(await pdfDoc.save()).toString('base64');

    // Documents upload & share
    const docRes = await request(app.getHttpServer())
      .post('/api/v1/documents/files')
      .set(authHeaders())
      .send({
        name: 'e2e-doc.pdf',
        mimeType: 'application/pdf',
        contentBase64: pdfBase64,
        tags: ['e2e'],
      })
      .expect(201);
    expect(docRes.body.sha256).toHaveLength(64);

    const shareRes = await request(app.getHttpServer())
      .post(`/api/v1/documents/files/${docRes.body.id}/share`)
      .set(authHeaders())
      .send({ expiresInHours: 24 })
      .expect(201);

    await request(app.getHttpServer())
      .get(`/api/v1/documents/share/${shareRes.body.shareToken}`)
      .expect(200);

    // Sign template + request + public completion
    const tplRes = await request(app.getHttpServer())
      .post('/api/v1/sign/templates')
      .set(authHeaders())
      .send({
        name: 'E2E Contract Template',
        sourceFileName: 'e2e-contract.pdf',
        pdfBase64,
        fields: [
          {
            id: 'sig-1',
            type: 'signature',
            label: 'Chữ ký',
            role: 'Khách hàng',
            page: 1,
            x: 0.1,
            y: 0.7,
            width: 0.3,
            height: 0.08,
            required: true,
          },
        ],
      })
      .expect(201);

    const reqRes = await request(app.getHttpServer())
      .post('/api/v1/sign/requests')
      .set(authHeaders())
      .send({
        templateId: tplRes.body.id,
        title: 'E2E Sign Request',
        signerName: 'Nguyen Van Test',
        signerEmail: 'test@example.com',
      })
      .expect(201);

    const signedRes = await request(app.getHttpServer())
      .post(`/api/v1/sign/public/${reqRes.body.token}/complete`)
      .send({
        signerName: 'Nguyen Van Test',
        fieldValues: { 'sig-1': 'Nguyen Van Test' },
      })
      .expect(201);

    expect(signedRes.body.state).toBe('signed');
    expect(signedRes.body.signedSha256).toHaveLength(64);
    expect(signedRes.body.signedDocumentId).toBeTruthy();
  });

  it('evaluates live =ERP.* Spreadsheet formulas, verifies Equity Cap Table = 100%, and ESG CO2e totals', async () => {
    // 1. Spreadsheet live formula + xlsx export
    const wbRes = await request(app.getHttpServer())
      .post('/api/v1/spreadsheet/workbooks')
      .set(authHeaders())
      .send({
        name: 'E2E Live Sheet',
        sheets: [
          {
            name: 'Report',
            rows: 5,
            cols: 3,
            cells: {
              A1: 'Revenue 511',
              B1: '=ERP.ACCOUNT_BALANCE("511")',
              A2: 'Double Revenue',
              B2: '=B1*2',
            },
          },
        ],
      })
      .expect(201);

    const vals = wbRes.body.evaluatedSheets[0].values;
    expect(typeof vals.B1).toBe('number');
    expect(vals.B1).toBeGreaterThan(0);
    expect(vals.B2).toBe(vals.B1 * 2);

    const xlsxRes = await request(app.getHttpServer())
      .get(`/api/v1/spreadsheet/workbooks/${wbRes.body.id}/export-xlsx`)
      .set(authHeaders())
      .expect(200);
    expect(xlsxRes.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );

    // 2. Equity Cap Table ownership totals 100%
    const capRes = await request(app.getHttpServer())
      .get('/api/v1/equity/cap-table')
      .set(authHeaders())
      .expect(200);
    if (capRes.body.rows.length > 0) {
      const sumDiluted = capRes.body.rows.reduce(
        (s: number, r: { fullyDilutedPct: number }) => s + r.fullyDilutedPct,
        0,
      );
      expect(Math.abs(sumDiluted - 100)).toBeLessThan(0.1);
    }

    // 3. ESG CO2e calculation
    const esgRes = await request(app.getHttpServer())
      .post('/api/v1/esg/emissions')
      .set(authHeaders())
      .send({
        period: '2026-Q3',
        scope: 'scope_2',
        category: 'Điện năng',
        activityLabel: 'E2E Office Power',
        quantity: 1000,
        unit: 'kWh',
        emissionFactor: 0.6766,
      })
      .expect(201);
    expect(esgRes.body.co2eKg).toBe(676.6);

    const dashRes = await request(app.getHttpServer())
      .get('/api/v1/esg/dashboard')
      .set(authHeaders())
      .expect(200);
    expect(dashRes.body.totalCo2eKg).toBeGreaterThanOrEqual(676.6);
  });
});
