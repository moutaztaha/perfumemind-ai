import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { EncryptionService } from '../../common/services/encryption.service';
import { AiSettingsService } from './ai-settings.service';
import { AiSettingsController } from './ai-settings.controller';

@Module({
  imports: [PrismaModule],
  controllers: [AiSettingsController],
  providers: [AiSettingsService, EncryptionService],
  exports: [AiSettingsService],
})
export class AiSettingsModule {}
