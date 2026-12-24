export const COMPANY_HEADER = 'x-company-id';
export const COMPANY_HEADER_DISPLAY = 'X-Company-Id';

export const MODULE_CATEGORIES = [
  'Core & Master Data',
  'Sales & Revenue',
  'Finance & Accounting',
  'Inventory & Manufacturing',
  'Website & Digital',
  'Marketing',
  'Services',
  'Human Resources',
  'Productivity & Studio',
] as const;

export type ModuleCategory = (typeof MODULE_CATEGORIES)[number];

export const PERMISSION_ACTIONS = ['read', 'create', 'write', 'delete'] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];
