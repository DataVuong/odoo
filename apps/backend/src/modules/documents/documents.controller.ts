import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  CreateDocumentFolderSchema,
  ShareDocumentSchema,
  UploadDocumentFileSchema,
  type DocumentFileDto,
  type DocumentFolderDto,
} from '@erp/shared';
import type { Response } from 'express';
import {
  Public,
  RequireModule,
  RequirePermission,
} from '../../core/rbac/decorators';
import { DocumentsService } from './documents.service';

@RequireModule('documents')
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get('folders')
  @RequirePermission('documents.document_file.read')
  listFolders(): Promise<DocumentFolderDto[]> {
    return this.documentsService.listFolders();
  }

  @Post('folders')
  @RequirePermission('documents.document_file.create')
  createFolder(@Body() body: unknown): Promise<DocumentFolderDto> {
    const parsed = CreateDocumentFolderSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.documentsService.createFolder(parsed.data);
  }

  @Get('files')
  @RequirePermission('documents.document_file.read')
  listFiles(
    @Query('folderId') folderId?: string,
    @Query('tag') tag?: string,
  ): Promise<DocumentFileDto[]> {
    return this.documentsService.listFiles({ folderId, tag });
  }

  @Post('files')
  @RequirePermission('documents.document_file.create')
  uploadFile(@Body() body: unknown): Promise<DocumentFileDto> {
    const parsed = UploadDocumentFileSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.documentsService.uploadFile(parsed.data);
  }

  @Post('files/:id/versions')
  @RequirePermission('documents.document_file.write')
  uploadVersion(
    @Param('id') id: string,
    @Body() body: { contentBase64: string; mimeType?: string },
  ): Promise<DocumentFileDto> {
    if (!body?.contentBase64) {
      throw new BadRequestException('contentBase64 is required');
    }
    return this.documentsService.uploadNewVersion(id, body);
  }

  @Get('files/:id/content')
  @RequirePermission('documents.document_file.read')
  async downloadContent(@Param('id') id: string, @Res() res: Response) {
    const { buffer, mimeType, name } =
      await this.documentsService.getFileContent(id);
    res.setHeader('Content-Type', mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(name)}"`,
    );
    res.send(buffer);
  }

  @Post('files/:id/share')
  @RequirePermission('documents.document_file.write')
  shareFile(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<DocumentFileDto> {
    const parsed = ShareDocumentSchema.safeParse(body ?? {});
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.documentsService.createShareLink(id, parsed.data);
  }

  @Post('files/:id/create-vendor-bill')
  @RequirePermission('documents.document_file.write')
  createVendorBill(
    @Param('id') id: string,
    @Body() body?: { partnerId?: string; amount?: number },
  ) {
    return this.documentsService.createVendorBillFromFile(id, body);
  }

  @Post('files/:id/create-expense')
  @RequirePermission('documents.document_file.write')
  createExpense(
    @Param('id') id: string,
    @Body() body?: { amount?: number; category?: string },
  ) {
    return this.documentsService.createExpenseFromFile(id, body);
  }

  // Public share endpoints
  @Public()
  @Get('share/:token')
  getSharedMeta(@Param('token') token: string): Promise<DocumentFileDto> {
    return this.documentsService.getSharedFileMeta(token);
  }

  @Public()
  @Get('share/:token/content')
  async getSharedContent(@Param('token') token: string, @Res() res: Response) {
    const { buffer, mimeType, name } =
      await this.documentsService.getSharedFileContent(token);
    res.setHeader('Content-Type', mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(name)}"`,
    );
    res.send(buffer);
  }
}
