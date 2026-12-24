import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { HealthService } from './health.service';

describe('HealthService', () => {
  let service: HealthService;
  let prismaMock: { $queryRawUnsafe: jest.Mock };
  let redisMock: { ping: jest.Mock };

  beforeEach(async () => {
    prismaMock = { $queryRawUnsafe: jest.fn() };
    redisMock = { ping: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: RedisService, useValue: redisMock },
      ],
    }).compile();

    service = module.get<HealthService>(HealthService);
  });

  it('returns ok when postgres and redis are up', async () => {
    prismaMock.$queryRawUnsafe.mockResolvedValue([{ '?column?': 1 }]);
    redisMock.ping.mockResolvedValue('PONG');

    const result = await service.check();
    expect(result.status).toBe('ok');
    expect(result.services.backend.status).toBe('up');
    expect(result.services.postgres.status).toBe('up');
    expect(result.services.redis.status).toBe('up');
  });

  it('returns degraded when postgres or redis is down', async () => {
    prismaMock.$queryRawUnsafe.mockRejectedValue(new Error('DB unreachable'));
    redisMock.ping.mockResolvedValue('PONG');

    const result = await service.check();
    expect(result.status).toBe('degraded');
    expect(result.services.postgres.status).toBe('down');
    expect(result.services.postgres.error).toBe('DB unreachable');
    expect(result.services.redis.status).toBe('up');
  });
});
