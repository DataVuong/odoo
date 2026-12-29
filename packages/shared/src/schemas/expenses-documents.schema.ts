import { z } from 'zod';

// ==================== EXPENSES ====================

export const ExpensePaidBySchema = z.enum(['employee', 'company']);
export type ExpensePaidBy = z.infer<typeof ExpensePaidBySchema>;

export const ExpenseStateSchema = z.enum([
  'draft',
  'reported',
  'approved',
  'done',
  'refused',
]);
export type ExpenseState = z.infer<typeof ExpenseStateSchema>;

export const ExpenseSheetStateSchema = z.enum([
  'draft',
  'submitted',
  'approved',
  'posted',
  'paid',
  'refused',
]);
export type ExpenseSheetState = z.infer<typeof ExpenseSheetStateSchema>;

export const CreateExpenseSchema = z.object({
  name: z.string().trim().min(1),
  category: z.string().trim().min(1).default('Công tác phí'),
  date: z.string().datetime().optional(),
  amount: z.number().positive(),
  paidBy: ExpensePaidBySchema.default('employee'),
  receiptUrl: z.string().optional().nullable(),
  documentFileId: z.string().uuid().optional().nullable(),
  description: z.string().optional().nullable(),
});
export type CreateExpenseInput = z.infer<typeof CreateExpenseSchema>;

export const CreateExpenseSheetSchema = z.object({
  name: z.string().trim().min(1),
  expenseIds: z.array(z.string().uuid()).min(1),
  note: z.string().optional().nullable(),
});
export type CreateExpenseSheetInput = z.infer<typeof CreateExpenseSheetSchema>;

export interface HrExpenseDto {
  id: string;
  companyId: string;
  name: string;
  employeeId: string;
  sheetId?: string | null;
  category: string;
  date: string;
  amount: number;
  paidBy: ExpensePaidBy;
  state: ExpenseState;
  receiptUrl?: string | null;
  documentFileId?: string | null;
  description?: string | null;
  createdAt: string;
}

export interface HrExpenseSheetDto {
  id: string;
  companyId: string;
  code: string;
  name: string;
  employeeId: string;
  state: ExpenseSheetState;
  totalAmount: number;
  accountingMoveId?: string | null;
  paymentMoveId?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  note?: string | null;
  expenses: HrExpenseDto[];
  createdAt: string;
}

// ==================== DOCUMENTS ====================

export const CreateDocumentFolderSchema = z.object({
  name: z.string().trim().min(1),
  parentId: z.string().uuid().optional().nullable(),
  description: z.string().optional().nullable(),
});
export type CreateDocumentFolderInput = z.infer<
  typeof CreateDocumentFolderSchema
>;

export const UploadDocumentFileSchema = z.object({
  folderId: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(1),
  mimeType: z.string().trim().min(1).default('application/pdf'),
  contentBase64: z.string().min(1),
  tags: z.array(z.string()).default([]),
});
export type UploadDocumentFileInput = z.infer<typeof UploadDocumentFileSchema>;

export const ShareDocumentSchema = z.object({
  expiresInHours: z.number().int().min(1).max(720).default(72),
});
export type ShareDocumentInput = z.infer<typeof ShareDocumentSchema>;

export interface DocumentFolderDto {
  id: string;
  companyId: string;
  name: string;
  parentId?: string | null;
  description?: string | null;
  fileCount: number;
}

export interface DocumentVersionDto {
  id: string;
  version: number;
  mimeType: string;
  sizeBytes: number;
  sha256?: string | null;
  createdAt: string;
}

export interface DocumentFileDto {
  id: string;
  companyId: string;
  folderId?: string | null;
  folderName?: string | null;
  name: string;
  mimeType: string;
  sizeBytes: number;
  version: number;
  tags: string[];
  shareToken?: string | null;
  shareExpiresAt?: string | null;
  linkedModel?: string | null;
  linkedId?: string | null;
  sha256?: string | null;
  versions?: DocumentVersionDto[];
  createdAt: string;
  updatedAt: string;
}

// ==================== SIGN ====================

export const SignFieldTypeSchema = z.enum([
  'signature',
  'name',
  'date',
  'text',
  'checkbox',
]);
export type SignFieldType = z.infer<typeof SignFieldTypeSchema>;

export const SignFieldPlacementSchema = z.object({
  id: z.string().min(1),
  type: SignFieldTypeSchema,
  label: z.string().min(1),
  role: z.string().default('Khách hàng'),
  page: z.number().int().min(1).default(1),
  x: z.number().min(0).max(1), // normalized 0..1 of page width
  y: z.number().min(0).max(1), // normalized 0..1 from top
  width: z.number().min(0.05).max(1).default(0.25),
  height: z.number().min(0.02).max(0.5).default(0.07),
  required: z.boolean().default(true),
});
export type SignFieldPlacement = z.infer<typeof SignFieldPlacementSchema>;

export const CreateSignTemplateSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().optional().nullable(),
  sourceFileName: z.string().trim().min(1),
  pdfBase64: z.string().min(1),
  fields: z.array(SignFieldPlacementSchema).default([]),
});
export type CreateSignTemplateInput = z.infer<typeof CreateSignTemplateSchema>;

export const UpdateSignTemplateFieldsSchema = z.object({
  fields: z.array(SignFieldPlacementSchema),
});

export const CreateSignRequestSchema = z.object({
  templateId: z.string().uuid(),
  title: z.string().trim().min(1),
  signerName: z.string().trim().min(1),
  signerEmail: z.string().trim().email(),
  signerRole: z.string().default('Khách hàng'),
});
export type CreateSignRequestInput = z.infer<typeof CreateSignRequestSchema>;

export const CompleteSignRequestSchema = z.object({
  signerName: z.string().trim().min(1),
  fieldValues: z.record(z.string()),
});
export type CompleteSignRequestInput = z.infer<
  typeof CompleteSignRequestSchema
>;

export interface SignTemplateDto {
  id: string;
  companyId: string;
  name: string;
  description?: string | null;
  sourceFileName: string;
  fields: SignFieldPlacement[];
  createdAt: string;
}

export interface SignRequestDto {
  id: string;
  companyId: string;
  code: string;
  templateId: string;
  templateName?: string;
  title: string;
  state: 'draft' | 'sent' | 'signed' | 'cancelled';
  signerName: string;
  signerEmail: string;
  signerRole: string;
  token: string;
  fieldValues: Record<string, string>;
  signedAt?: string | null;
  signedSha256?: string | null;
  signedDocumentId?: string | null;
  createdAt: string;
}
