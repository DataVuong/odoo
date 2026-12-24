import { z } from 'zod';

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export type LoginInput = z.infer<typeof LoginSchema>;

export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(1),
});

export type RefreshTokenInput = z.infer<typeof RefreshTokenSchema>;

export interface CompanyDto {
  id: string;
  name: string;
  code: string;
  currency: string;
  logoUrl?: string | null;
}

export interface RoleDto {
  id: string;
  name: string;
  permissions: string[]; // <module>.<model>.<read|create|write|delete>
}

export interface UserDto {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  activeCompanyId: string;
  companies: CompanyDto[];
  roles: RoleDto[];
}

export interface AuthTokensDto {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthLoginResponse {
  tokens: AuthTokensDto;
  user: UserDto;
}
