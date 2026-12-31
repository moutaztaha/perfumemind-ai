import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminTaxonomyService } from './admin-taxonomy.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { AiSettingsModule } from '../ai-settings/ai-settings.module';
import { ImagesModule } from '../images/images.module';
import { AdminGuard } from '../../common/guards/admin.guard';

@Module({
  imports: [PrismaModule, AiSettingsModule, ImagesModule],
  controllers: [AdminController],
  providers: [AdminService, AdminTaxonomyService, AdminGuard],
  exports: [AdminService, AdminTaxonomyService],
})
export class AdminModule {}
