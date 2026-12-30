import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreatePartnerSchema,
  UpdatePartnerSchema,
  type PartnerDto,
} from '@erp/shared';
import { RequireModule, RequirePermission } from '../../core/rbac/decorators';
import { ContactsService } from './contacts.service';
import { previewContacts } from './contact-import';

@RequireModule('contacts')
@Controller('contacts')
export class ContactsController {
  constructor(private readonly contactsService: ContactsService) {}

  @Get()
  @RequirePermission('contacts.res_partner.read')
  async list(
    @Query('search') search?: string,
    @Query('isCustomer') isCustomer?: string,
    @Query('isVendor') isVendor?: string,
    @Query('isEmployee') isEmployee?: string,
    @Query('archived') archived?: string,
  ): Promise<PartnerDto[]> {
    return this.contactsService.list({
      search,
      isCustomer: isCustomer !== undefined ? isCustomer === 'true' : undefined,
      isVendor: isVendor !== undefined ? isVendor === 'true' : undefined,
      isEmployee: isEmployee !== undefined ? isEmployee === 'true' : undefined,
      archived: archived === 'true',
    });
  }

  @Get(':id')
  @RequirePermission('contacts.res_partner.read')
  async getById(@Param('id') id: string): Promise<PartnerDto> {
    return this.contactsService.getById(id);
  }

  @Post('import/preview')
  @RequirePermission('contacts.res_partner.create')
  preview(@Body() body: { fileName: string; content: string }) {
    return previewContacts(body);
  }

  @Post('import')
  @RequirePermission('contacts.res_partner.create')
  importContacts(@Body() body: unknown) {
    const result = CreatePartnerSchema.omit({parentId:true, addresses:true, customFields:true})
      .array().min(1).max(1000).safeParse(body);
    if (!result.success) throw new BadRequestException('Danh bạ không hợp lệ.');
    return this.contactsService.importContacts(result.data);
  }

  @Post()
  @RequirePermission('contacts.res_partner.create')
  async create(@Body() body: unknown): Promise<PartnerDto> {
    const parsed = CreatePartnerSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.contactsService.create(parsed.data);
  }

  @Patch(':id')
  @RequirePermission('contacts.res_partner.write')
  async update(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<PartnerDto> {
    const parsed = UpdatePartnerSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.contactsService.update(id, parsed.data);
  }

  @Delete(':id')
  @RequirePermission('contacts.res_partner.delete')
  async archive(
    @Param('id') id: string,
  ): Promise<{ id: string; isArchived: boolean }> {
    return this.contactsService.archive(id);
  }

  @Post(':id/restore')
  @RequirePermission('contacts.res_partner.write')
  async restore(
    @Param('id') id: string,
  ): Promise<{ id: string; isArchived: boolean }> {
    return this.contactsService.restore(id);
  }
}
