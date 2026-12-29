import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateEquipmentInput,
  CreateMaintenanceRequestInput,
  MaintenanceEquipmentDto,
  MaintenanceRequestDto,
  MaintenanceStage,
  MaintenanceStatsDto,
} from '@erp/shared';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';

@Injectable()
export class MaintenanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async listEquipments(): Promise<MaintenanceEquipmentDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.maintenanceEquipment.findMany({
      where: { companyId, isArchived: false },
      include: { workcenter: true },
      orderBy: { code: 'asc' },
    });
    return rows.map((e) => ({
      id: e.id,
      code: e.code,
      name: e.name,
      serialNumber: e.serialNumber,
      category: e.category,
      workcenterId: e.workcenterId,
      workcenterName: e.workcenter?.name ?? null,
      location: e.location,
      preventiveIntervalDays: e.preventiveIntervalDays,
      nextMaintenanceDate: e.nextMaintenanceDate
        ? e.nextMaintenanceDate.toISOString()
        : null,
      status: e.status as MaintenanceEquipmentDto['status'],
    }));
  }

  async createEquipment(
    input: CreateEquipmentInput,
  ): Promise<MaintenanceEquipmentDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const code = input.code.toUpperCase();
    const exists = await this.prisma.maintenanceEquipment.findUnique({
      where: { companyId_code: { companyId, code } },
    });
    if (exists) {
      throw new ConflictException(`Mã thiết bị ${code} đã tồn tại.`);
    }

    const nextDate = new Date(
      Date.now() + input.preventiveIntervalDays * 86400000,
    );
    const created = await this.prisma.maintenanceEquipment.create({
      data: {
        companyId,
        code,
        name: input.name,
        serialNumber: input.serialNumber ?? null,
        category: input.category,
        workcenterId: input.workcenterId ?? null,
        location: input.location ?? null,
        preventiveIntervalDays: input.preventiveIntervalDays,
        nextMaintenanceDate: nextDate,
        status: 'operational',
        createdBy: userId ?? null,
      },
      include: { workcenter: true },
    });

    return {
      id: created.id,
      code: created.code,
      name: created.name,
      serialNumber: created.serialNumber,
      category: created.category,
      workcenterId: created.workcenterId,
      workcenterName: created.workcenter?.name ?? null,
      location: created.location,
      preventiveIntervalDays: created.preventiveIntervalDays,
      nextMaintenanceDate: created.nextMaintenanceDate
        ? created.nextMaintenanceDate.toISOString()
        : null,
      status: created.status as MaintenanceEquipmentDto['status'],
    };
  }

  async listRequests(): Promise<MaintenanceRequestDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.maintenanceRequest.findMany({
      where: { companyId, isArchived: false },
      include: { equipment: true },
      orderBy: { scheduledDate: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      title: r.title,
      equipmentId: r.equipmentId,
      equipmentName: r.equipment.name,
      requestType: r.requestType as 'preventive' | 'corrective',
      stage: r.stage as MaintenanceStage,
      priority: r.priority,
      scheduledDate: r.scheduledDate.toISOString(),
      startedAt: r.startedAt ? r.startedAt.toISOString() : null,
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
      durationHours: r.durationHours,
      description: r.description,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async createRequest(
    input: CreateMaintenanceRequestInput,
  ): Promise<MaintenanceRequestDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    const eq = await this.prisma.maintenanceEquipment.findFirst({
      where: { id: input.equipmentId, companyId, isArchived: false },
    });
    if (!eq) throw new NotFoundException(`Equipment ${input.equipmentId} not found`);

    const count = await this.prisma.maintenanceRequest.count({
      where: { companyId },
    });
    const code = `MNT/${new Date().getUTCFullYear()}/${String(count + 1).padStart(4, '0')}`;

    const created = await this.prisma.maintenanceRequest.create({
      data: {
        companyId,
        code,
        title: input.title,
        equipmentId: eq.id,
        requestType: input.requestType,
        stage: 'new',
        priority: input.priority,
        scheduledDate: input.scheduledDate
          ? new Date(input.scheduledDate)
          : new Date(),
        durationHours: input.durationHours,
        description: input.description ?? null,
        createdBy: userId ?? null,
      },
      include: { equipment: true },
    });

    return {
      id: created.id,
      code: created.code,
      title: created.title,
      equipmentId: created.equipmentId,
      equipmentName: created.equipment.name,
      requestType: created.requestType as 'preventive' | 'corrective',
      stage: created.stage as MaintenanceStage,
      priority: created.priority,
      scheduledDate: created.scheduledDate.toISOString(),
      startedAt: null,
      completedAt: null,
      durationHours: created.durationHours,
      description: created.description,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async moveStage(
    id: string,
    stage: MaintenanceStage,
  ): Promise<MaintenanceRequestDto> {
    const companyId = this.requireCompanyId();
    const req = await this.prisma.maintenanceRequest.findFirst({
      where: { id, companyId, isArchived: false },
    });
    if (!req) throw new NotFoundException(`MaintenanceRequest ${id} not found`);

    const now = new Date();
    const data: Record<string, unknown> = { stage };
    if (stage === 'in_progress' && !req.startedAt) {
      data.startedAt = now;
      await this.prisma.maintenanceEquipment.update({
        where: { id: req.equipmentId },
        data: { status: 'under_maintenance' },
      });
    } else if (stage === 'repaired') {
      data.completedAt = now;
      if (req.startedAt) {
        const hrs = Math.max(
          0.5,
          Math.round(((now.getTime() - req.startedAt.getTime()) / 3600000) * 10) /
            10,
        );
        data.durationHours = req.durationHours || hrs;
      }
      await this.prisma.maintenanceEquipment.update({
        where: { id: req.equipmentId },
        data: { status: 'operational' },
      });
    } else if (stage === 'scrap') {
      await this.prisma.maintenanceEquipment.update({
        where: { id: req.equipmentId },
        data: { status: 'broken' },
      });
    }

    await this.prisma.maintenanceRequest.update({ where: { id }, data });
    const all = await this.listRequests();
    return all.find((r) => r.id === id)!;
  }

  async schedulePreventiveForAll(): Promise<{ createdCount: number }> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const equipments = await this.prisma.maintenanceEquipment.findMany({
      where: { companyId, isArchived: false, status: { not: 'broken' } },
    });

    let createdCount = 0;
    let reqCount = await this.prisma.maintenanceRequest.count({
      where: { companyId },
    });

    for (const eq of equipments) {
      const targetDate =
        eq.nextMaintenanceDate ??
        new Date(Date.now() + eq.preventiveIntervalDays * 86400000);

      const existsOpen = await this.prisma.maintenanceRequest.findFirst({
        where: {
          companyId,
          equipmentId: eq.id,
          requestType: 'preventive',
          stage: { in: ['new', 'in_progress'] },
        },
      });
      if (existsOpen) continue;

      reqCount += 1;
      await this.prisma.maintenanceRequest.create({
        data: {
          companyId,
          code: `MNT/${new Date().getUTCFullYear()}/${String(reqCount).padStart(4, '0')}`,
          title: `Bảo dưỡng định kỳ: ${eq.name}`,
          equipmentId: eq.id,
          requestType: 'preventive',
          stage: 'new',
          priority: 1,
          scheduledDate: targetDate,
          durationHours: 2,
          description: `Lịch bảo dưỡng phòng ngừa tự động chu kỳ ${eq.preventiveIntervalDays} ngày.`,
          createdBy: userId ?? null,
        },
      });
      await this.prisma.maintenanceEquipment.update({
        where: { id: eq.id },
        data: {
          nextMaintenanceDate: new Date(
            targetDate.getTime() + eq.preventiveIntervalDays * 86400000,
          ),
        },
      });
      createdCount += 1;
    }

    return { createdCount };
  }

  async getStats(): Promise<MaintenanceStatsDto> {
    const companyId = this.requireCompanyId();
    const [totalEquipments, requests] = await Promise.all([
      this.prisma.maintenanceEquipment.count({
        where: { companyId, isArchived: false },
      }),
      this.prisma.maintenanceRequest.findMany({
        where: { companyId, isArchived: false },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const openRequests = requests.filter(
      (r) => r.stage === 'new' || r.stage === 'in_progress',
    ).length;
    const repaired = requests.filter((r) => r.stage === 'repaired');
    const mttrHours =
      repaired.length > 0
        ? Math.round(
            (repaired.reduce((s, r) => s + (r.durationHours || 1), 0) /
              repaired.length) *
              10,
          ) / 10
        : 0;

    // MTBF: average hours between corrective failures (default 720h if < 2 corrective failures)
    const corrective = requests.filter((r) => r.requestType === 'corrective');
    let mtbfHours = 720;
    if (corrective.length >= 2) {
      let totalGapHrs = 0;
      for (let i = 1; i < corrective.length; i += 1) {
        totalGapHrs +=
          (corrective[i].createdAt.getTime() -
            corrective[i - 1].createdAt.getTime()) /
          3600000;
      }
      mtbfHours = Math.max(
        1,
        Math.round((totalGapHrs / (corrective.length - 1)) * 10) / 10,
      );
    }

    return {
      totalEquipments,
      openRequests,
      repairedCount: repaired.length,
      mtbfHours,
      mttrHours,
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
