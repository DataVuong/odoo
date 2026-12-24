import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { RequestContextService } from './request-context.service';
import type { AuthenticatedUser } from '../auth/auth.types';

@Injectable()
export class CompanyContextInterceptor implements NestInterceptor {
  constructor(private readonly requestContext: RequestContextService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = req.user;

    if (!user) {
      return next.handle();
    }

    return new Observable((subscriber) => {
      this.requestContext.run(
        {
          userId: user.id,
          companyId: user.activeCompanyId,
          permissions: user.permissions,
        },
        () => {
          const subscription = next.handle().subscribe({
            next: (val) => subscriber.next(val),
            error: (err) => subscriber.error(err),
            complete: () => subscriber.complete(),
          });
          return () => subscription.unsubscribe();
        },
      );
    });
  }
}
