import { Test, TestingModule } from '@nestjs/testing';
import { RequestContextModule } from '../context/request-context.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { SequenceService } from './sequence.service';

describe('SequenceService (concurrent PostgreSQL test)', () => {
  let prisma: PrismaService;
  let service: SequenceService;
  let companyId: string;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, RequestContextModule],
      providers: [SequenceService],
    }).compile();

    prisma = module.get<PrismaService>(PrismaService);
    service = module.get<SequenceService>(SequenceService);

    const company = await prisma.company.upsert({
      where: { code: 'TEST_SEQ_CO' },
      update: {},
      create: { name: 'Sequence Test Co', code: 'TEST_SEQ_CO' },
    });
    companyId = company.id;

    await prisma.irSequence.upsert({
      where: { companyId_code: { companyId, code: 'test.concurrent' } },
      update: { nextNumber: 1 },
      create: {
        companyId,
        code: 'test.concurrent',
        name: 'Concurrent Test',
        prefix: 'TST/{year}/{seq:04d}',
        padding: 4,
        nextNumber: 1,
        step: 1,
      },
    });
  });

  afterAll(async () => {
    await prisma.irSequence.deleteMany({ where: { companyId } });
    await prisma.company.delete({ where: { id: companyId } });
    await prisma.$disconnect();
  });

  it('generates unique sequential codes under concurrent calls', async () => {
    const year = String(new Date().getUTCFullYear());
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        service.nextCode('test.concurrent', companyId),
      ),
    );

    const unique = new Set(results);
    expect(unique.size).toBe(10);
    for (let i = 1; i <= 10; i++) {
      const expected = `TST/${year}/${String(i).padStart(4, '0')}`;
      expect(unique.has(expected)).toBe(true);
    }
  });
});
