import { Module } from '@nestjs/common';
import { RecommendationsController } from './recommendations.controller';
import { RecommendationsService } from './recommendations.service';
import { AiSettingsModule } from '../ai-settings/ai-settings.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { ImagesModule } from '../images/images.module';
import { AdminModule } from '../admin/admin.module';

@Module({
  imports: [AiSettingsModule, PrismaModule, ImagesModule, AdminModule],
  controllers: [RecommendationsController],
  providers: [RecommendationsService],
  exports: [RecommendationsService],
})
export class RecommendationsModule {}
