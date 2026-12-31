import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { SchedulerService } from './scheduler.service';

@Module({
  imports: [
    BullModule.registerQueue(
      { name: 'crawl-discovery' },
      { name: 'crawl-detail' },
      { name: 'crawl-reviews' },
      { name: 'ai-embedding' },
    ),
  ],
  providers: [SchedulerService],
  exports: [SchedulerService],
})
export class SchedulerModule {}
