import { Global, Module } from '@nestjs/common';
import { ChatterController } from './chatter.controller';
import { ChatterService } from './chatter.service';

@Global()
@Module({
  controllers: [ChatterController],
  providers: [ChatterService],
  exports: [ChatterService],
})
export class ChatterModule {}
