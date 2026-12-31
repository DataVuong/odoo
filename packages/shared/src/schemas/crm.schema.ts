import { z } from 'zod';

export const CrmLeadTypeSchema = z.enum(['lead', 'opportunity']);
export type CrmLeadType = z.infer<typeof CrmLeadTypeSchema>;

export const CrmLeadStateSchema = z.enum(['active', 'won', 'lost']);
export type CrmLeadState = z.infer<typeof CrmLeadStateSchema>;

export const CreateCrmStageSchema = z.object({
  name: z.string().min(1),
  sequence: z.number().int().min(0).default(10),
  defaultProbability: z.number().min(0).max(100).default(10),
  isWon: z.boolean().default(false),
  fold: z.boolean().default(false),
  rottingDays: z.number().int().min(0).max(365).default(0),
  guidance: z.string().nullable().optional(),
  teamIds: z.array(z.string().uuid()).default([]),
});
export const UpdateCrmStageSchema = CreateCrmStageSchema.partial().extend({
  applyProbabilityToExisting: z.boolean().optional(),
  automation: z.object({
    assigneeId: z.string().uuid().optional(),
    activitySummary: z.string().trim().min(1).optional(),
    activityDays: z.number().int().min(0).max(365).optional(),
  }).optional(),
});
export type UpdateCrmStageInput = z.infer<typeof UpdateCrmStageSchema>;
export type CreateCrmStageInput = z.infer<typeof CreateCrmStageSchema>;

export const CreateCrmTeamSchema = z.object({
  name: z.string().min(1),
  leaderId: z.string().uuid().optional().nullable(),
});
export type CreateCrmTeamInput = z.infer<typeof CreateCrmTeamSchema>;
export const TeamDetailsSchema = CreateCrmTeamSchema.extend({
  name: z.string().trim().min(1),
  leaderId: z.string().uuid().nullable(),
  emailAlias: z.string().trim().email().nullable(),
  emailPolicy: z.enum(['everyone', 'internal', 'members']),
  memberIds: z.array(z.string().uuid()),
});
export type TeamDetails = z.infer<typeof TeamDetailsSchema>;

export const CreateCrmLostReasonSchema = z.object({
  name: z.string().min(1),
});
export type CreateCrmLostReasonInput = z.infer<typeof CreateCrmLostReasonSchema>;

export const CreateCrmLeadSchema = z.object({
  name: z.string().min(1),
  type: CrmLeadTypeSchema.default('opportunity'),
  stageId: z.string().uuid().optional().nullable(),
  teamId: z.string().uuid().optional().nullable(),
  assigneeId: z.string().uuid().optional().nullable(),
  partnerId: z.string().uuid().optional().nullable(),
  contactName: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  phone: z.string().optional().nullable(),
  expectedRevenue: z.number().nonnegative().default(0),
  expectedClosing: z.string().datetime({ offset: true }).nullable().optional(),
  probability: z.number().min(0).max(100).optional(),
  priority: z.number().int().min(0).max(3).default(1),
  description: z.string().optional().nullable(),
  tags: z.array(z.string()).default([]),
  customFields: z.record(z.unknown()).default({}),
});
export type CreateCrmLeadInput = z.infer<typeof CreateCrmLeadSchema>;

export const UpdateCrmLeadSchema = CreateCrmLeadSchema.partial();
export type UpdateCrmLeadInput = z.infer<typeof UpdateCrmLeadSchema>;

export const MoveCrmLeadStageSchema = z.object({
  stageId: z.string().uuid(),
  probability: z.number().min(0).max(100).optional(),
});
export type MoveCrmLeadStageInput = z.infer<typeof MoveCrmLeadStageSchema>;

export const MarkCrmLeadLostSchema = z.object({
  lostReasonId: z.string().uuid().optional().nullable(),
  lostNote: z.string().optional().nullable(),
});
export type MarkCrmLeadLostInput = z.infer<typeof MarkCrmLeadLostSchema>;

export interface CrmStageDto {
  id: string;
  companyId: string;
  name: string;
  sequence: number;
  defaultProbability: number;
  isWon: boolean;
  fold?: boolean;
  rottingDays?: number;
  guidance?: string | null;
  teamIds?: string[];
  automation?: { assigneeId?: string; activitySummary?: string; activityDays?: number };
}

export interface CrmTeamDto {
  emailAlias?: string | null;
  emailPolicy?: string;
  memberIds?: string[];
  id: string;
  companyId: string;
  name: string;
  leaderId?: string | null;
}

export interface CrmLostReasonDto {
  id: string;
  companyId: string;
  name: string;
}

export interface CrmAssigneeDto {
  id: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
}

export interface CrmLeadDto {
  id: string;
  companyId: string;
  name: string;
  type: CrmLeadType;
  state: CrmLeadState;
  stageId?: string | null;
  stageName?: string | null;
  teamId?: string | null;
  assigneeId?: string | null;
  partnerId?: string | null;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  expectedRevenue: number;
  expectedClosing?: string | null;
  probability: number;
  weightedRevenue: number;
  priority: number;
  lostReasonId?: string | null;
  lostNote?: string | null;
  description?: string | null;
  tags: string[];
  quotationCount?: number;
  customFields: Record<string, unknown>;
  isArchived: boolean;
  stageChangedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmForecastColumn {
  key: string;
  label: string;
  total: number;
  opportunities: CrmLeadDto[];
}
