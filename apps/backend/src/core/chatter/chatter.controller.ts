import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  CreateMailActivitySchema,
  CreateMailMessageSchema,
  UpdateMailActivitySchema,
  type MailActivityDto,
  type MailMessageDto,
} from '@erp/shared';
import { ChatterService } from './chatter.service';

@Controller('chatter')
export class ChatterController {
  constructor(private readonly chatterService: ChatterService) {}

  @Get(':resModel/:resId/messages')
  async listMessages(
    @Param('resModel') resModel: string,
    @Param('resId') resId: string,
  ): Promise<MailMessageDto[]> {
    return this.chatterService.listMessages(resModel, resId);
  }

  @Post('messages')
  async createMessage(@Body() body: unknown): Promise<MailMessageDto> {
    const parsed = CreateMailMessageSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.chatterService.createMessage(parsed.data);
  }

  @Get(':resModel/:resId/activities')
  async listActivities(
    @Param('resModel') resModel: string,
    @Param('resId') resId: string,
  ): Promise<MailActivityDto[]> {
    return this.chatterService.listActivities(resModel, resId);
  }

  @Post('activities')
  async createActivity(@Body() body: unknown): Promise<MailActivityDto> {
    const parsed = CreateMailActivitySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.chatterService.createActivity(parsed.data);
  }

  @Patch('activities/:id')
  async updateActivity(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<MailActivityDto> {
    const parsed = UpdateMailActivitySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.chatterService.updateActivity(id, parsed.data);
  }
}
