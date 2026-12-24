import type { UserDto } from '@erp/shared';

export interface JwtPayload {
  sub: string;
  email: string;
  type: 'access' | 'refresh';
}

export interface AuthenticatedUser extends UserDto {
  permissions: string[];
}
