import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module';
import { SpreadsheetController } from './spreadsheet.controller';
import { SpreadsheetService } from './spreadsheet.service';

@Module({
  imports: [AccountingModule],
  controllers: [SpreadsheetController],
  providers: [SpreadsheetService],
  exports: [SpreadsheetService],
})
export class SpreadsheetModule {}
