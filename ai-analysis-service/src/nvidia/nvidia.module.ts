import { Module, Global } from '@nestjs/common';
import { NvidiaService } from './nvidia.service';
import { AiProviderService } from './ai-provider.service';
import { AiSettingsWebhookController } from './ai-settings-webhook.controller';

@Global()
@Module({
  controllers: [AiSettingsWebhookController],
  providers: [AiProviderService, NvidiaService],
  exports: [AiProviderService, NvidiaService],
})
export class NvidiaModule {}
