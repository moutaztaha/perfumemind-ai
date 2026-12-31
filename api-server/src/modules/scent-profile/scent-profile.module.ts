import { Module } from '@nestjs/common';
import { ScentProfileController } from './scent-profile.controller';
import { ScentProfileService } from './scent-profile.service';
import { AiSettingsModule } from '../ai-settings/ai-settings.module';
import { ImagesModule } from '../images/images.module';
import { AdminModule } from '../admin/admin.module';

@Module({
  imports: [AiSettingsModule, ImagesModule, AdminModule],
  controllers: [ScentProfileController],
  providers: [ScentProfileService],
  exports: [ScentProfileService],
})
export class ScentProfileModule {}
