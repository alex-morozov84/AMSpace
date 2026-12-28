import { Module } from '@nestjs/common'

import { MediaModule } from '../../infrastructure/media/index.js'
import { StorageModule } from '../../infrastructure/storage/index.js'
import { PrismaModule } from '../../prisma/index.js'
import { OrganizationsModule } from '../organizations/organizations.module.js'

import { ArchiveController } from './archive.controller.js'
import { ArchiveService } from './archive.service.js'
@Module({
  imports: [PrismaModule, OrganizationsModule, StorageModule, MediaModule],
  providers: [ArchiveService],
  controllers: [ArchiveController],
})
export class NumismaticsModule {}
