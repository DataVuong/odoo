import { RequestContextService } from '../context/request-context.service';
import { PrismaService } from '../prisma/prisma.service';
import { ChatterService } from './chatter.service';

describe('ChatterService', () => {
  it('records system_tracking diff only when tracked fields change', async () => {
    const createMock = jest.fn().mockResolvedValue({
      id: 'msg-1',
      resModel: 'sale.order',
      resId: 'rec-1',
      messageType: 'system_tracking',
      body: 'Updated fields: state, amountTotal',
      authorId: 'user-1',
      author: { fullName: 'Admin' },
      trackingValues: [
        { field: 'state', oldValue: 'draft', newValue: 'sale' },
      ],
      attachments: [],
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });

    const prismaMock = {
      mailMessage: { create: createMock },
    } as unknown as PrismaService;

    const ctx = new RequestContextService();
    const service = new ChatterService(prismaMock, ctx);

    const noDiff = await service.trackFieldChanges({
      companyId: 'co-1',
      authorId: 'user-1',
      resModel: 'sale.order',
      resId: 'rec-1',
      before: { state: 'draft', note: 'abc' },
      after: { state: 'draft', note: 'xyz' },
      trackedFields: ['state'],
    });
    expect(noDiff).toBeNull();
    expect(createMock).not.toHaveBeenCalled();

    const withDiff = await service.trackFieldChanges({
      companyId: 'co-1',
      authorId: 'user-1',
      resModel: 'sale.order',
      resId: 'rec-1',
      before: { state: 'draft' },
      after: { state: 'sale' },
      trackedFields: ['state'],
    });
    expect(withDiff?.messageType).toBe('system_tracking');
    expect(createMock).toHaveBeenCalledTimes(1);
  });
});
