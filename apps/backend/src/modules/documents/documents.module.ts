import { Module } from '@nestjs/common';
import { ExpensesModule } from '../expenses/expenses.module';
import { InvoicingModule } from '../invoicing/invoicing.module';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';

@Module({
  imports: [InvoicingModule, ExpensesModule],
  controllers: [DocumentsController],
  providers: [DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
