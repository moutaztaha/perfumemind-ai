import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { SearchIndexWorker } from './search-index.worker';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'search-index',
    }),
  ],
  providers: [SearchIndexWorker],
})
export class WorkersModule {}
