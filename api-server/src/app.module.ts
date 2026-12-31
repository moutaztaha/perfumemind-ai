import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { PerfumesModule } from './modules/perfumes/perfumes.module';
import { BrandsModule } from './modules/brands/brands.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { SearchModule } from './modules/search/search.module';
import { RecommendationsModule } from './modules/recommendations/recommendations.module';
import { AdminModule } from './modules/admin/admin.module';
import { GraphModule } from './modules/graph/graph.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { HealthModule } from './modules/health/health.module';
import { AiSettingsModule } from './modules/ai-settings/ai-settings.module';
import { ImagesModule } from './modules/images/images.module';
import { ScentProfileModule } from './modules/scent-profile/scent-profile.module';
import configuration from './config/configuration';
import { validate } from './config/validation';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validate,
      envFilePath: ['.env'],
    }),
    // Rate limiting: 60 requests/min per IP for general endpoints
    ThrottlerModule.forRoot([{
      name: 'default',
      ttl: 60_000,
      limit: 60,
    }, {
      name: 'ai',
      ttl: 60_000,
      limit: 10, // Stricter for AI endpoints
    }]),
    EventEmitterModule.forRoot(),
    PrismaModule,
    PerfumesModule,
    BrandsModule,
    CategoriesModule,
    SearchModule,
    RecommendationsModule,
    AdminModule,
    GraphModule,
    JobsModule,
    HealthModule,
    AiSettingsModule,
    ImagesModule,
    ScentProfileModule,
  ],
})
export class AppModule {}
