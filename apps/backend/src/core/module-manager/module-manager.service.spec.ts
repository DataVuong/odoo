import { ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ModuleManagerService } from './module-manager.service';

describe('ModuleManagerService', () => {
  let service: ModuleManagerService;
  let store: Map<
    string,
    {
      id: string;
      key: string;
      name: string;
      category: string;
      version: string;
      icon: string;
      summary: string;
      depends: string[];
      routes: unknown[];
      permissions: string[];
      autoInstall: boolean;
      state: string;
      installedAt: Date | null;
    }
  >;

  beforeEach(() => {
    store = new Map([
      [
        'contacts',
        {
          id: '1',
          key: 'contacts',
          name: 'Contacts',
          category: 'Core & Master Data',
          version: '1.0.0',
          icon: 'users',
          summary: 'Partner directory',
          depends: [],
          routes: [],
          permissions: [],
          autoInstall: false,
          state: 'uninstalled',
          installedAt: null,
        },
      ],
      [
        'sales',
        {
          id: '2',
          key: 'sales',
          name: 'Sales',
          category: 'Sales & Revenue',
          version: '1.0.0',
          icon: 'shopping-cart',
          summary: 'Sales orders',
          depends: ['contacts'],
          routes: [],
          permissions: [],
          autoInstall: false,
          state: 'uninstalled',
          installedAt: null,
        },
      ],
    ]);

    const prismaMock = {
      irModule: {
        findUnique: jest.fn(({ where }: { where: { key: string } }) =>
          Promise.resolve(store.get(where.key) ?? null),
        ),
        findMany: jest.fn(
          ({
            where,
          }: {
            where?: {
              state?: string;
              key?: { not: string };
              depends?: { has: string };
            };
          }) => {
            const all = Array.from(store.values());
            if (!where) return Promise.resolve(all);
            return Promise.resolve(
              all.filter(
                (m) =>
                  (!where.state || m.state === where.state) &&
                  (!where.key?.not || m.key !== where.key.not) &&
                  (!where.depends?.has || m.depends.includes(where.depends.has)),
              ),
            );
          },
        ),
        update: jest.fn(
          ({
            where,
            data,
          }: {
            where: { key: string };
            data: { state: string; installedAt: Date | null };
          }) => {
            const item = store.get(where.key)!;
            const updated = { ...item, ...data };
            store.set(where.key, updated);
            return Promise.resolve(updated);
          },
        ),
      },
    } as unknown as PrismaService;

    service = new ModuleManagerService(prismaMock);
  });

  it('automatically installs dependencies when installing a module', async () => {
    const res = await service.installModule('sales');
    expect(res.module.state).toBe('installed');
    expect(res.affectedModules).toEqual(['contacts', 'sales']);
    expect(store.get('contacts')?.state).toBe('installed');
  });

  it('blocks uninstalling a module that another installed module depends on', async () => {
    await service.installModule('sales');
    await expect(service.uninstallModule('contacts')).rejects.toThrow(
      ConflictException,
    );
  });
});
