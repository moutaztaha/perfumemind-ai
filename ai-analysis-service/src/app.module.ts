import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { NvidiaModule } from './nvidia/nvidia.module';
import { DnaModule } from './dna/dna.module';
import { CategorizationModule } from './categorization/categorization.module';
import { SimilarityModule } from './similarity/similarity.module';
import { EmbeddingModule } from './embedding/embedding.module';
import { LanguageModule } from './language/language.module';
import { RecommendationModule } from './recommendation/recommendation.module';
import { WorkersModule } from './workers/workers.module';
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
    BullModule.registerQueue(
      { name: 'ai-extraction' },
      { name: 'ai-embedding' },
      { name: 'ai-similarity' },
      { name: 'ai-categorization' },
    ),
    NvidiaModule,
    DnaModule,
    CategorizationModule,
    SimilarityModule,
    EmbeddingModule,
    LanguageModule,
    RecommendationModule,
    WorkersModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
