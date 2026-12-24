import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import {
  ModuleManifestSchema,
  type IrModuleDto,
  type ModuleActionResponse,
  type ModuleRoute,
} from '@erp/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ModuleManagerService implements OnModuleInit {
  private readonly logger = new Logger(ModuleManagerService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    await this.syncManifestsFromDisk().catch((err) => {
      this.logger.warn(
        `Skipping manifest sync on startup: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }

  async syncManifestsFromDisk(
    modulesDir = path.resolve(process.cwd(), 'src/modules'),
  ): Promise<number> {
    let entries: string[];
    try {
      const dirEntries = await fs.readdir(modulesDir, { withFileTypes: true });
      entries = dirEntries.filter((d) => d.isDirectory()).map((d) => d.name);
    } catch {
      return 0;
    }

    let synced = 0;
    for (const folder of entries) {
      const manifestPath = path.join(modulesDir, folder, 'manifest.json');
      try {
        const raw = await fs.readFile(manifestPath, 'utf-8');
        const parsed = ModuleManifestSchema.safeParse(JSON.parse(raw));
        if (!parsed.success) {
          this.logger.warn(
            `Invalid manifest.json in "${folder}": ${parsed.error.message}`,
          );
          continue;
        }

        const m = parsed.data;
        const existing = await this.prisma.irModule.findUnique({
          where: { key: m.key },
          select: { state: true },
        });

        const shouldAutoInstall = !existing && m.autoInstall;

        await this.prisma.irModule.upsert({
          where: { key: m.key },
          create: {
            key: m.key,
            name: m.name,
            category: m.category,
            version: m.version,
            icon: m.icon,
            summary: m.summary,
            depends: m.depends,
            routes: m.routes as unknown as Prisma.InputJsonValue,
            permissions: m.permissions,
            autoInstall: m.autoInstall,
            state: shouldAutoInstall ? 'installed' : 'uninstalled',
            installedAt: shouldAutoInstall ? new Date() : null,
          },
          update: {
            name: m.name,
            category: m.category,
            version: m.version,
            icon: m.icon,
            summary: m.summary,
            depends: m.depends,
            routes: m.routes as unknown as Prisma.InputJsonValue,
            permissions: m.permissions,
            autoInstall: m.autoInstall,
          },
        });
        synced += 1;
      } catch {
        // Folder without manifest.json is ignored
      }
    }

    return synced;
  }

  async listApps(): Promise<IrModuleDto[]> {
    const rows = await this.prisma.irModule.findMany({
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    return rows.map((row) => this.toDto(row));
  }

  async installModule(key: string): Promise<ModuleActionResponse> {
    const installedOrder: string[] = [];
    const visiting = new Set<string>();
    const visited = new Set<string>();

    const installRecursive = async (targetKey: string): Promise<void> => {
      if (visited.has(targetKey)) {
        return;
      }
      if (visiting.has(targetKey)) {
        throw new ConflictException(
          `Circular module dependency detected at "${targetKey}"`,
        );
      }

      visiting.add(targetKey);
      const mod = await this.prisma.irModule.findUnique({
        where: { key: targetKey },
      });

      if (!mod) {
        throw new NotFoundException(`Module "${targetKey}" not found`);
      }

      for (const depKey of mod.depends) {
        await installRecursive(depKey);
      }

      if (mod.state !== 'installed') {
        await this.prisma.irModule.update({
          where: { key: targetKey },
          data: {
            state: 'installed',
            installedAt: new Date(),
          },
        });
        installedOrder.push(targetKey);
      }

      visiting.delete(targetKey);
      visited.add(targetKey);
    };

    await installRecursive(key);

    const updated = await this.prisma.irModule.findUnique({
      where: { key },
    });
    if (!updated) {
      throw new NotFoundException(`Module "${key}" not found`);
    }

    return {
      module: this.toDto(updated),
      affectedModules: installedOrder,
    };
  }

  async uninstallModule(key: string): Promise<ModuleActionResponse> {
    const mod = await this.prisma.irModule.findUnique({
      where: { key },
    });

    if (!mod) {
      throw new NotFoundException(`Module "${key}" not found`);
    }

    if (mod.state !== 'installed') {
      throw new BadRequestException(`Module "${key}" is not installed`);
    }

    const dependents = await this.prisma.irModule.findMany({
      where: {
        state: 'installed',
        key: { not: key },
        depends: { has: key },
      },
      select: { key: true },
    });

    if (dependents.length > 0) {
      const names = dependents.map((d) => d.key).join(', ');
      throw new ConflictException(
        `Cannot uninstall "${key}" because installed modules depend on it: ${names}`,
      );
    }

    const updated = await this.prisma.irModule.update({
      where: { key },
      data: {
        state: 'uninstalled',
        installedAt: null,
      },
    });

    return {
      module: this.toDto(updated),
      affectedModules: [key],
    };
  }

  private toDto(row: {
    id: string;
    key: string;
    name: string;
    category: string;
    version: string;
    icon: string;
    summary: string;
    depends: string[];
    routes: Prisma.JsonValue;
    permissions: string[];
    autoInstall: boolean;
    state: string;
    installedAt: Date | null;
  }): IrModuleDto {
    return {
      id: row.id,
      key: row.key,
      name: row.name,
      category: row.category,
      version: row.version,
      icon: row.icon,
      summary: row.summary,
      depends: row.depends,
      routes: Array.isArray(row.routes)
        ? (row.routes as unknown as ModuleRoute[])
        : [],
      permissions: row.permissions,
      autoInstall: row.autoInstall,
      state: row.state === 'installed' ? 'installed' : 'uninstalled',
      installedAt: row.installedAt ? row.installedAt.toISOString() : null,
    };
  }
}
