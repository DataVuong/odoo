import { z } from 'zod';

// ==================== MANUFACTURING & SHOP FLOOR ====================

export const CreateWorkcenterSchema = z.object({
  code: z.string().trim().min(1),
  name: z.string().trim().min(1),
  capacity: z.number().positive().default(1),
  costPerHour: z.number().nonnegative().default(200000),
  efficiency: z.number().positive().default(100),
});
export type CreateWorkcenterInput = z.infer<typeof CreateWorkcenterSchema>;

export const CreateBomSchema = z.object({
  productId: z.string().uuid(),
  productQty: z.number().positive().default(1),
  note: z.string().optional().nullable(),
  byproducts: z
    .array(
      z.object({
        productId: z.string().uuid(),
        productName: z.string(),
        quantity: z.number().positive(),
      }),
    )
    .default([]),
  lines: z
    .array(
      z.object({
        componentProductId: z.string().uuid(),
        componentName: z.string().trim().min(1),
        quantity: z.number().positive(),
      }),
    )
    .min(1),
  operations: z
    .array(
      z.object({
        workcenterId: z.string().uuid(),
        name: z.string().trim().min(1),
        sequence: z.number().int().default(10),
        durationMinutes: z.number().positive().default(30),
        instructions: z.string().optional().nullable(),
      }),
    )
    .default([]),
});
export type CreateBomInput = z.infer<typeof CreateBomSchema>;

export const CreateProductionSchema = z.object({
  bomId: z.string().uuid(),
  qtyToProduce: z.number().positive().default(1),
  scheduledDate: z.string().datetime().optional(),
  note: z.string().optional().nullable(),
});
export type CreateProductionInput = z.infer<typeof CreateProductionSchema>;

export const CompleteWorkorderSchema = z.object({
  qtyProduced: z.number().nonnegative(),
  qtyScrap: z.number().nonnegative().default(0),
});
export type CompleteWorkorderInput = z.infer<typeof CompleteWorkorderSchema>;

export interface MrpWorkcenterDto {
  id: string;
  code: string;
  name: string;
  capacity: number;
  costPerHour: number;
  efficiency: number;
}

export interface MrpBomDto {
  id: string;
  code: string;
  productId: string;
  productName?: string;
  productQty: number;
  version: number;
  isActive: boolean;
  byproducts: Array<{
    productId: string;
    productName: string;
    quantity: number;
  }>;
  note?: string | null;
  lines: Array<{
    id: string;
    componentProductId: string;
    componentName: string;
    quantity: number;
  }>;
  operations: Array<{
    id: string;
    workcenterId: string;
    workcenterName?: string;
    name: string;
    sequence: number;
    durationMinutes: number;
    instructions?: string | null;
  }>;
}

export interface MrpWorkorderDto {
  id: string;
  productionId: string;
  productionCode?: string;
  productName?: string;
  workcenterId: string;
  workcenterName?: string;
  name: string;
  sequence: number;
  state: 'pending' | 'in_progress' | 'paused' | 'done';
  durationExpectedMin: number;
  durationActualMin: number;
  qtyToProduce?: number;
  qtyProduced: number;
  qtyScrap: number;
  instructions?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
}

export interface MrpProductionDto {
  id: string;
  code: string;
  productId: string;
  productName?: string;
  bomId: string;
  bomCode?: string;
  bomVersion?: number;
  qtyToProduce: number;
  qtyProduced: number;
  state: 'draft' | 'confirmed' | 'in_progress' | 'done' | 'cancel';
  scheduledDate: string;
  completedAt?: string | null;
  unitCost: number;
  totalCost: number;
  note?: string | null;
  workorders: MrpWorkorderDto[];
  createdAt: string;
}

// ==================== PLM ====================

export const EcoStageSchema = z.enum([
  'new',
  'in_review',
  'approved',
  'applied',
]);
export type EcoStage = z.infer<typeof EcoStageSchema>;

export const EcoChangeItemSchema = z.object({
  action: z.enum(['add', 'update', 'remove']),
  componentProductId: z.string().uuid(),
  componentName: z.string().trim().min(1),
  oldQty: z.number().nonnegative().optional(),
  newQty: z.number().nonnegative().optional(),
});
export type EcoChangeItem = z.infer<typeof EcoChangeItemSchema>;

export const CreateEcoSchema = z.object({
  name: z.string().trim().min(1),
  bomId: z.string().uuid(),
  ecoType: z.enum(['bom_change', 'routing_change']).default('bom_change'),
  description: z.string().optional().nullable(),
  proposedChanges: z.array(EcoChangeItemSchema).min(1),
});
export type CreateEcoInput = z.infer<typeof CreateEcoSchema>;

export interface MrpEcoDto {
  id: string;
  code: string;
  name: string;
  bomId: string;
  bomCode?: string;
  bomVersion?: number;
  productName?: string;
  ecoType: 'bom_change' | 'routing_change';
  stage: EcoStage;
  proposedChanges: EcoChangeItem[];
  newBomId?: string | null;
  description?: string | null;
  appliedAt?: string | null;
  createdAt: string;
}

// ==================== QUALITY ====================

export const QualityCheckTypeSchema = z.enum(['pass_fail', 'measure', 'photo']);
export type QualityCheckType = z.infer<typeof QualityCheckTypeSchema>;

export const QualityAlertStageSchema = z.enum([
  'new',
  'in_progress',
  'root_cause',
  'solved',
]);
export type QualityAlertStage = z.infer<typeof QualityAlertStageSchema>;

export const CreateQualityPointSchema = z.object({
  name: z.string().trim().min(1),
  triggerOperation: z
    .enum(['picking_in', 'picking_out', 'manufacturing'])
    .default('picking_in'),
  productId: z.string().uuid().optional().nullable(),
  checkType: QualityCheckTypeSchema.default('pass_fail'),
  normMin: z.number().optional().nullable(),
  normMax: z.number().optional().nullable(),
  normUnit: z.string().optional().nullable(),
  instructions: z.string().optional().nullable(),
});
export type CreateQualityPointInput = z.infer<typeof CreateQualityPointSchema>;

export const EvaluateQualityCheckSchema = z.object({
  passed: z.boolean().optional(),
  measuredValue: z.number().optional().nullable(),
  photoUrl: z.string().optional().nullable(),
  note: z.string().optional().nullable(),
});
export type EvaluateQualityCheckInput = z.infer<
  typeof EvaluateQualityCheckSchema
>;

export interface QualityPointDto {
  id: string;
  name: string;
  triggerOperation: 'picking_in' | 'picking_out' | 'manufacturing';
  productId?: string | null;
  productName?: string | null;
  checkType: QualityCheckType;
  normMin?: number | null;
  normMax?: number | null;
  normUnit?: string | null;
  instructions?: string | null;
}

export interface QualityCheckDto {
  id: string;
  code: string;
  pointId: string;
  pointName?: string;
  pickingId?: string | null;
  pickingCode?: string | null;
  productionId?: string | null;
  productionCode?: string | null;
  productId?: string | null;
  productName?: string | null;
  checkType: QualityCheckType;
  normMin?: number | null;
  normMax?: number | null;
  normUnit?: string | null;
  state: 'pending' | 'pass' | 'fail';
  measuredValue?: number | null;
  photoUrl?: string | null;
  note?: string | null;
  checkedAt?: string | null;
  createdAt: string;
}

export interface QualityAlertDto {
  id: string;
  code: string;
  title: string;
  checkId?: string | null;
  productId?: string | null;
  productName?: string | null;
  stage: QualityAlertStage;
  priority: number;
  rootCause?: string | null;
  correctiveAction?: string | null;
  createdAt: string;
}

// ==================== MAINTENANCE ====================

export const MaintenanceStageSchema = z.enum([
  'new',
  'in_progress',
  'repaired',
  'scrap',
]);
export type MaintenanceStage = z.infer<typeof MaintenanceStageSchema>;

export const CreateEquipmentSchema = z.object({
  code: z.string().trim().min(1),
  name: z.string().trim().min(1),
  serialNumber: z.string().optional().nullable(),
  category: z.string().default('Máy móc sản xuất'),
  workcenterId: z.string().uuid().optional().nullable(),
  location: z.string().optional().nullable(),
  preventiveIntervalDays: z.number().int().positive().default(30),
});
export type CreateEquipmentInput = z.infer<typeof CreateEquipmentSchema>;

export const CreateMaintenanceRequestSchema = z.object({
  title: z.string().trim().min(1),
  equipmentId: z.string().uuid(),
  requestType: z.enum(['preventive', 'corrective']).default('corrective'),
  priority: z.number().int().min(1).max(3).default(2),
  scheduledDate: z.string().datetime().optional(),
  durationHours: z.number().nonnegative().default(1),
  description: z.string().optional().nullable(),
});
export type CreateMaintenanceRequestInput = z.infer<
  typeof CreateMaintenanceRequestSchema
>;

export interface MaintenanceEquipmentDto {
  id: string;
  code: string;
  name: string;
  serialNumber?: string | null;
  category: string;
  workcenterId?: string | null;
  workcenterName?: string | null;
  location?: string | null;
  preventiveIntervalDays: number;
  nextMaintenanceDate?: string | null;
  status: 'operational' | 'under_maintenance' | 'broken';
}

export interface MaintenanceRequestDto {
  id: string;
  code: string;
  title: string;
  equipmentId: string;
  equipmentName?: string;
  requestType: 'preventive' | 'corrective';
  stage: MaintenanceStage;
  priority: number;
  scheduledDate: string;
  startedAt?: string | null;
  completedAt?: string | null;
  durationHours: number;
  description?: string | null;
  createdAt: string;
}

export interface MaintenanceStatsDto {
  totalEquipments: number;
  openRequests: number;
  repairedCount: number;
  mtbfHours: number;
  mttrHours: number;
}
