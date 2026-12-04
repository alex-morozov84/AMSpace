import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Put,
  Query,
  Res,
  type StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-fastify'
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger'
import type { Response } from 'express'

import {
  AuthType,
  FINANCE_ATTACHMENT_CONTENT_TYPES,
  FINANCE_ATTACHMENT_MAX_BYTES,
  financeAttachmentDownloadQuerySchema,
  financeAttachmentListSchema,
  financeAttachmentPathSchema,
  financeAttachmentSchema,
} from '@amcore/shared'

import { NotFoundException } from '../../common/exceptions/index.js'
import { createSchemaDto } from '../../common/schemas/schema-dto.js'
import { SchemaResponse } from '../../common/schemas/schema-response.js'
import { StorageDownloadService } from '../../infrastructure/storage/index.js'
import { Auth } from '../auth/decorators/auth.decorator.js'
import { CurrentUser } from '../auth/decorators/current-user.decorator.js'
import {
  OrganizationContextBoundary,
  RequestContextPolicy,
} from '../auth/organization-context/request-context-policy.js'

import type { UploadedAttachment } from './finance-attachment-data.js'
import { FinanceAttachmentsService } from './finance-attachments.service.js'

class AttachmentDownloadQueryDto extends createSchemaDto(financeAttachmentDownloadQuerySchema) {}
class AttachmentDto extends createSchemaDto(financeAttachmentSchema) {}
class AttachmentListDto extends createSchemaDto(financeAttachmentListSchema) {}
class AttachmentPathDto extends createSchemaDto(financeAttachmentPathSchema) {}
class AttachmentOperationDto extends createSchemaDto(
  financeAttachmentPathSchema.pick({ operationId: true })
) {}

@ApiTags('finance')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Personal bearer required' })
@ApiResponse({ status: 403, description: 'Finance application access is required' })
@ApiResponse({ status: 404, description: 'The operation or attachment is unavailable' })
@Controller('finance/operations/:operationId/attachments')
@Auth(AuthType.Bearer)
@OrganizationContextBoundary({ apiRoots: [] })
export class FinanceAttachmentsController {
  constructor(
    private readonly attachments: FinanceAttachmentsService,
    private readonly downloads: StorageDownloadService
  ) {}

  @Get()
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List available attachments for a personal finance operation' })
  @SchemaResponse({ type: AttachmentListDto, status: 200 })
  list(
    @CurrentUser('sub') ownerId: string,
    @Param({ schema: AttachmentOperationDto.schema }) path: AttachmentOperationDto
  ): Promise<AttachmentListDto> {
    return this.attachments.list(ownerId, path.operationId)
  }

  @Put(':attachmentId')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: FINANCE_ATTACHMENT_MAX_BYTES } }))
  @ApiOperation({ summary: 'Upload a private attachment with a stable client identifier' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiResponse({ status: 400, description: 'Missing file or unsupported format' })
  @ApiResponse({
    status: 409,
    description: 'FINANCE_ATTACHMENT_LIMIT_REACHED or identifier used for different content',
  })
  @ApiResponse({ status: 413, description: 'Attachment exceeds the maximum size' })
  @SchemaResponse({ type: AttachmentDto, status: 200 })
  upload(
    @CurrentUser('sub') ownerId: string,
    @Param({ schema: AttachmentPathDto.schema }) path: AttachmentPathDto,
    @UploadedFile() file: UploadedAttachment
  ): Promise<AttachmentDto> {
    return this.attachments.upload(ownerId, path, file)
  }

  @Get(':attachmentId')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Download a private finance attachment or a generated image variant' })
  @ApiQuery({ name: 'variant', enum: ['small', 'medium'], required: false })
  @ApiProduces(...FINANCE_ATTACHMENT_CONTENT_TYPES, 'application/octet-stream')
  @ApiOkResponse({ description: 'Attachment bytes', schema: { type: 'string', format: 'binary' } })
  async download(
    @CurrentUser('sub') ownerId: string,
    @Param({ schema: AttachmentPathDto.schema }) path: AttachmentPathDto,
    @Query({ schema: AttachmentDownloadQueryDto.schema }) query: AttachmentDownloadQueryDto,
    @Res({ passthrough: true }) response: Response
  ): Promise<StreamableFile> {
    const key = await this.attachments.findDownloadKey(ownerId, path, query.variant)
    try {
      return await this.downloads.streamObject(key, response)
    } catch (error) {
      if (query.variant && error instanceof NotFoundException) {
        await this.attachments.regeneratePreview(ownerId, path, key)
      }
      throw error
    }
  }

  @Delete(':attachmentId')
  @HttpCode(204)
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Remove a private attachment from a personal finance operation' })
  @ApiResponse({ status: 204, description: 'Attachment removed' })
  remove(
    @CurrentUser('sub') ownerId: string,
    @Param({ schema: AttachmentPathDto.schema }) path: AttachmentPathDto
  ): Promise<void> {
    return this.attachments.remove(ownerId, path)
  }
}
