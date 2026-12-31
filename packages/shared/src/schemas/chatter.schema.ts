import { z } from 'zod';

export const MailMessageTypeSchema = z.enum([
  'comment',
  'internal_note',
  'system_tracking',
]);

export type MailMessageType = z.infer<typeof MailMessageTypeSchema>;

export const CreateMailMessageSchema = z.object({
  resModel: z.string().min(1),
  resId: z.string().uuid(),
  messageType: MailMessageTypeSchema.default('comment'),
  body: z.string().min(1),
  attachmentIds: z.array(z.string().uuid()).optional(),
});

export type CreateMailMessageInput = z.infer<typeof CreateMailMessageSchema>;

export interface IrAttachmentDto {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  url: string;
  createdAt: string;
  createdBy: string;
}

export interface FieldChangeDiff {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface MailMessageDto {
  id: string;
  resModel: string;
  resId: string;
  messageType: MailMessageType;
  body: string;
  authorId: string;
  authorName: string;
  trackingValues?: FieldChangeDiff[] | null;
  attachments: IrAttachmentDto[];
  createdAt: string;
}

export const MailActivityTypeSchema = z.string().trim().min(1);

export type MailActivityType = z.infer<typeof MailActivityTypeSchema>;

export const CreateMailActivityTypeSchema = z.object({
  name: z.string().trim().min(1, 'Tên loại hoạt động không được để trống'),
  defaultSummary: z.string().trim().optional().nullable(),
  delayDays: z.number().int().min(0).max(365).default(0),
});
export type CreateMailActivityTypeInput = z.infer<
  typeof CreateMailActivityTypeSchema
>;

export const UpdateMailActivityTypeSchema =
  CreateMailActivityTypeSchema.partial();
export type UpdateMailActivityTypeInput = z.infer<
  typeof UpdateMailActivityTypeSchema
>;

export interface MailActivityTypeDto {
  id: string;
  companyId: string;
  name: string;
  code: string;
  defaultSummary?: string | null;
  delayDays: number;
}

export const MailActivityStateSchema = z.enum([
  'planned',
  'done',
  'cancelled',
]);

export type MailActivityState = z.infer<typeof MailActivityStateSchema>;

export const CreateMailActivitySchema = z.object({
  resModel: z.string().min(1),
  resId: z.string().uuid(),
  activityType: MailActivityTypeSchema,
  summary: z.string().min(1),
  note: z.string().optional(),
  dueDate: z.string().datetime(),
  assigneeId: z.string().uuid(),
});

export type CreateMailActivityInput = z.infer<typeof CreateMailActivitySchema>;

export const UpdateMailActivitySchema = z.object({
  activityType: MailActivityTypeSchema.optional(),
  state: MailActivityStateSchema.optional(),
  summary: z.string().min(1).optional(),
  note: z.string().nullable().optional(),
  dueDate: z.string().datetime().optional(),
  assigneeId: z.string().uuid().optional(),
});

export type UpdateMailActivityInput = z.infer<typeof UpdateMailActivitySchema>;

export interface MailActivityDto {
  id: string;
  resModel: string;
  resId: string;
  activityType: MailActivityType;
  state: MailActivityState;
  summary: string;
  note?: string | null;
  dueDate: string;
  assigneeId: string;
  assigneeName: string;
  createdAt: string;
}
