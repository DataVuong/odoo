import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module';
import { SignController } from './sign.controller';
import { SignService } from './sign.service';

@Module({
  imports: [DocumentsModule],
  controllers: [SignController],
  providers: [SignService],
  exports: [SignService],
})
export class SignModule {}
