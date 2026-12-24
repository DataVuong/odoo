import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';

export interface RequestContextData {
  userId: string;
  companyId: string;
  permissions: string[];
}

@Injectable()
export class RequestContextService {
  private readonly storage = new AsyncLocalStorage<RequestContextData>();

  run<T>(context: RequestContextData, callback: () => T): T {
    return this.storage.run(context, callback);
  }

  get(): RequestContextData | undefined {
    return this.storage.getStore();
  }

  getUserId(): string | undefined {
    return this.storage.getStore()?.userId;
  }

  getCompanyId(): string | undefined {
    return this.storage.getStore()?.companyId;
  }

  hasPermission(permission: string): boolean {
    const perms = this.storage.getStore()?.permissions ?? [];
    return perms.includes('*') || perms.includes(permission);
  }
}
