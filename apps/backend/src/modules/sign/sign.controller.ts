import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import {
  CompleteSignRequestSchema,
  CreateSignRequestSchema,
  CreateSignTemplateSchema,
  UpdateSignTemplateFieldsSchema,
  type SignRequestDto,
  type SignTemplateDto,
} from '@erp/shared';
import type { Response } from 'express';
import {
  Public,
  RequireModule,
  RequirePermission,
} from '../../core/rbac/decorators';
import { SignService } from './sign.service';

@RequireModule('sign')
@Controller('sign')
export class SignController {
  constructor(private readonly signService: SignService) {}

  @Get('templates')
  @RequirePermission('sign.sign_request.read')
  listTemplates(): Promise<SignTemplateDto[]> {
    return this.signService.listTemplates();
  }

  @Post('templates')
  @RequirePermission('sign.sign_request.create')
  createTemplate(@Body() body: unknown): Promise<SignTemplateDto> {
    const parsed = CreateSignTemplateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.signService.createTemplate(parsed.data);
  }

  @Patch('templates/:id/fields')
  @RequirePermission('sign.sign_request.write')
  updateFields(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<SignTemplateDto> {
    const parsed = UpdateSignTemplateFieldsSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.signService.updateTemplateFields(id, parsed.data.fields);
  }

  @Get('templates/:id/pdf')
  @RequirePermission('sign.sign_request.read')
  async getTemplatePdf(@Param('id') id: string, @Res() res: Response) {
    const { buffer, name } = await this.signService.getTemplatePdf(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(name)}"`,
    );
    res.send(buffer);
  }

  @Get('requests')
  @RequirePermission('sign.sign_request.read')
  listRequests(): Promise<SignRequestDto[]> {
    return this.signService.listRequests();
  }

  @Post('requests')
  @RequirePermission('sign.sign_request.create')
  createRequest(@Body() body: unknown): Promise<SignRequestDto> {
    const parsed = CreateSignRequestSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.signService.createRequest(parsed.data);
  }

  @Get('requests/:id/signed-pdf')
  @RequirePermission('sign.sign_request.read')
  async getSignedPdf(@Param('id') id: string, @Res() res: Response) {
    const { buffer, name } = await this.signService.getSignedPdfById(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(name)}"`,
    );
    res.send(buffer);
  }

  // Public signing portal endpoints
  @Public()
  @Get('public/:token')
  getPublic(@Param('token') token: string) {
    return this.signService.getPublicRequest(token);
  }

  @Public()
  @Get('public/:token/pdf')
  async getPublicPdf(@Param('token') token: string, @Res() res: Response) {
    const { buffer, name } = await this.signService.getPublicPdf(token, false);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(name)}"`,
    );
    res.send(buffer);
  }

  @Public()
  @Get('public/:token/signed-pdf')
  async getPublicSignedPdf(
    @Param('token') token: string,
    @Res() res: Response,
  ) {
    const { buffer, name } = await this.signService.getPublicPdf(token, true);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(name)}"`,
    );
    res.send(buffer);
  }

  @Public()
  @Post('public/:token/complete')
  completePublic(
    @Param('token') token: string,
    @Body() body: unknown,
  ): Promise<SignRequestDto> {
    const parsed = CompleteSignRequestSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.signService.completePublicSign(token, parsed.data);
  }
}
