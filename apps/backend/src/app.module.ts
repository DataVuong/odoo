import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AuthModule } from './core/auth/auth.module';
import { JwtAuthGuard } from './core/auth/jwt-auth.guard';
import { ChatterModule } from './core/chatter/chatter.module';
import { CompanyContextInterceptor } from './core/context/company-context.interceptor';
import { RequestContextModule } from './core/context/request-context.module';
import { HealthModule } from './core/health/health.module';
import { ModuleManagerModule } from './core/module-manager/module-manager.module';
import { PrismaModule } from './core/prisma/prisma.module';
import { ModuleActiveGuard } from './core/rbac/module-active.guard';
import { PermissionGuard } from './core/rbac/permission.guard';
import { RedisModule } from './core/redis/redis.module';
import { SequenceModule } from './core/sequences/sequence.module';
import { AccountingModule } from './modules/accounting/accounting.module';
import { ContactsModule } from './modules/contacts/contacts.module';
import { CrmModule } from './modules/crm/crm.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { EquityModule } from './modules/equity/equity.module';
import { EsgModule } from './modules/esg/esg.module';
import { ExpensesModule } from './modules/expenses/expenses.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { InvoicingModule } from './modules/invoicing/invoicing.module';
import { MaintenanceModule } from './modules/maintenance/maintenance.module';
import { ManufacturingModule } from './modules/manufacturing/manufacturing.module';
import { PlmModule } from './modules/plm/plm.module';
import { PosModule } from './modules/pos/pos.module';
import { ProductsModule } from './modules/products/products.module';
import { PurchaseModule } from './modules/purchase/purchase.module';
import { QualityModule } from './modules/quality/quality.module';
import { RentalModule } from './modules/rental/rental.module';
import { SalesModule } from './modules/sales/sales.module';
import { SettingsModule } from './modules/settings/settings.module';
import { ShopFloorModule } from './modules/shop_floor/shop-floor.module';
import { SignModule } from './modules/sign/sign.module';
import { SpreadsheetModule } from './modules/spreadsheet/spreadsheet.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    PrismaModule,
    RedisModule,
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: Number(process.env.REDIS_PORT || 6379),
      },
    }),
    RequestContextModule,
    AuthModule,
    ModuleManagerModule,
    SequenceModule,
    ChatterModule,
    HealthModule,
    ContactsModule,
    ProductsModule,
    SettingsModule,
    CrmModule,
    SalesModule,
    PosModule,
    SubscriptionsModule,
    RentalModule,
    AccountingModule,
    InvoicingModule,
    ExpensesModule,
    DocumentsModule,
    SignModule,
    SpreadsheetModule,
    EquityModule,
    EsgModule,
    InventoryModule,
    PurchaseModule,
    ManufacturingModule,
    ShopFloorModule,
    PlmModule,
    QualityModule,
    MaintenanceModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ModuleActiveGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: CompanyContextInterceptor,
    },
  ],
})
export class AppModule {}
