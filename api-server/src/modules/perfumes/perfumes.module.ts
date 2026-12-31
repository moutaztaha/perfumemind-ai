import { Module } from '@nestjs/common';
import { PerfumesController } from './perfumes.controller';
import { PerfumesService } from './perfumes.service';
import { AiSettingsModule } from '../ai-settings/ai-settings.module';
import { ImagesModule } from '../images/images.module';
import { AdminModule } from '../admin/admin.module';

@Module({
  imports: [AiSettingsModule, ImagesModule, AdminModule],
  controllers: [PerfumesController],
  providers: [PerfumesService],
  exports: [PerfumesService],
})
export class PerfumesModule {}
