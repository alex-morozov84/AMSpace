import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Put,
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
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger'
import type { Response } from 'express'

import {
  archiveSchema,
  AuthType,
  COIN_MAX_BYTES,
  COIN_MIMES,
  type CoinCommand,
  coinCommandSchema,
  coinDownloadSchema,
  coinFileSchema,
  coinUploadedSchema,
  type RequestPrincipal,
} from '@amcore/shared'

import { createSchemaDto } from '../../common/schemas/schema-dto.js'
import { SchemaResponse } from '../../common/schemas/schema-response.js'
import { StorageDownloadService } from '../../infrastructure/storage/index.js'
import { Auth } from '../auth/decorators/auth.decorator.js'
import { CurrentUser } from '../auth/decorators/current-user.decorator.js'
import {
  OrganizationContextBoundary,
  RequestContextPolicy,
} from '../auth/organization-context/request-context-policy.js'

import { ArchiveService } from './archive.service.js'
class ArchiveDto extends createSchemaDto(archiveSchema) {}
const CommandDto = createSchemaDto(coinCommandSchema, 'CoinCommandDto')
class FileDto extends createSchemaDto(coinFileSchema) {}
class DownloadDto extends createSchemaDto(coinDownloadSchema) {}
class UploadedDto extends createSchemaDto(coinUploadedSchema) {}
@ApiTags('numismatics')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Personal bearer required' })
@ApiResponse({ status: 403, description: 'Private archive access denied' })
@ApiResponse({ status: 404, description: 'Archive item unavailable' })
@ApiResponse({ status: 409, description: 'Version, command or photo conflict' })
@ApiResponse({ status: 400, description: 'Invalid input or unsupported photo' })
@Controller('numismatics')
@Auth(AuthType.Bearer)
@OrganizationContextBoundary({ apiRoots: [] })
export class ArchiveController {
  constructor(
    private readonly service: ArchiveService,
    private readonly downloads: StorageDownloadService
  ) {}
  @Get()
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Read the private collection and unfinished uploads' })
  @SchemaResponse({ type: ArchiveDto, status: 200 })
  read(@CurrentUser() actor: RequestPrincipal): Promise<ArchiveDto> {
    return this.service.read(actor)
  }
  @Put()
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Create the archive, record a place, manage photos or update a coin' })
  @SchemaResponse({ type: ArchiveDto, status: 200 })
  change(
    @CurrentUser() actor: RequestPrincipal,
    @Body({ schema: CommandDto.schema }) command: CoinCommand
  ): Promise<ArchiveDto> {
    return this.service.change(actor, command)
  }
  @Put('uploads/:batchId/:id')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Store one private original by stable photo ID' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiResponse({ status: 413, description: 'Photo exceeds 6 MiB' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: COIN_MAX_BYTES } }))
  @SchemaResponse({ type: UploadedDto, status: 200 })
  upload(
    @CurrentUser() actor: RequestPrincipal,
    @Param({ schema: FileDto.schema }) path: FileDto,
    @UploadedFile() file: { buffer: Buffer }
  ): Promise<UploadedDto> {
    return this.service.upload(actor, path.batchId, path.id, file?.buffer)
  }
  @Get('photos/:id/:variant')
  @RequestContextPolicy({ kind: 'personal' })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Download the original or a private small or medium copy' })
  @ApiProduces(...COIN_MIMES, 'application/octet-stream')
  @ApiOkResponse({ description: 'Private photo', schema: { type: 'string', format: 'binary' } })
  async download(
    @CurrentUser() actor: RequestPrincipal,
    @Param({ schema: DownloadDto.schema }) path: DownloadDto,
    @Res({ passthrough: true }) response: Response
  ): Promise<StreamableFile> {
    const key = await this.service.download(actor, path.id, path.variant)
    return this.downloads.streamObject(key, response)
  }
}
