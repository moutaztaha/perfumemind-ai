import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { ImageDownloadWorker } from './workers/image-download.worker';
import { ImageProcessorService } from './services/image-processor.service';
import { ImageDedupService } from './services/image-dedup.service';
import { StorageService } from './services/storage.service';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const password = configService.get<string>('REDIS_PASSWORD');
        return {
          connection: {
            host: configService.get<string>('REDIS_HOST') || 'localhost',
            port: parseInt(configService.get<string>('REDIS_PORT') || '6379', 10),
            ...(password ? { password } : {}),
          },
        };
      },
      inject: [ConfigService],
    }),
    BullModule.registerQueue({
      name: 'image-download',
    }),
  ],
  controllers: [HealthController],
  providers: [ImageDownloadWorker, ImageProcessorService, ImageDedupService, StorageService],
})
export class AppModule {}
