import { Global, Module } from '@nestjs/common';
import { CompanyContextInterceptor } from './company-context.interceptor';
import { RequestContextService } from './request-context.service';

@Global()
@Module({
  providers: [RequestContextService, CompanyContextInterceptor],
  exports: [RequestContextService, CompanyContextInterceptor],
})
export class RequestContextModule {}
