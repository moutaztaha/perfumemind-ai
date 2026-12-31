import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { ElasticsearchModule } from './elasticsearch/elasticsearch.module';
import { WorkersModule } from './workers/workers.module';
import { HealthModule } from './health/health.module';
import { SearchModule } from './search/search.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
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
    ElasticsearchModule,
    WorkersModule,
    HealthModule,
    SearchModule,
  ],
})
export class AppModule {}
