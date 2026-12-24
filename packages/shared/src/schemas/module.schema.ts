import { z } from 'zod';

export const ModuleRouteSchema = z.object({
  label: z.string().min(1),
  path: z.string().min(1),
  icon: z.string().optional(),
});

export const ModuleManifestSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]+$/),
  name: z.string().min(1),
  category: z.string().min(1),
  version: z.string().min(1),
  icon: z.string().min(1),
  summary: z.string(),
  depends: z.array(z.string()).default([]),
  routes: z.array(ModuleRouteSchema).default([]),
  permissions: z.array(z.string()).default([]),
  autoInstall: z.boolean().default(false),
});

export type ModuleRoute = z.infer<typeof ModuleRouteSchema>;
export type ModuleManifest = z.infer<typeof ModuleManifestSchema>;

export type ModuleInstallState = 'installed' | 'uninstalled';

export interface IrModuleDto extends ModuleManifest {
  id: string;
  state: ModuleInstallState;
  installedAt?: string | null;
}

export interface ModuleActionResponse {
  module: IrModuleDto;
  affectedModules: string[];
}
