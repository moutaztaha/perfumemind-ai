import { Controller, Post, HttpCode, HttpStatus, Logger } from '@nestjs/common';
import { NvidiaService } from './nvidia.service';

@Controller('api/ai-settings')
export class AiSettingsWebhookController {
  private readonly logger = new Logger(AiSettingsWebhookController.name);

  constructor(private readonly nvidiaService: NvidiaService) {}

  @Post('reload')
  @HttpCode(HttpStatus.OK)
  async reloadSettings() {
    this.logger.log('Received settings reload webhook trigger.');
    await this.nvidiaService.reloadSettings();
    return {
      success: true,
      message: 'AI settings reloaded successfully',
    };
  }
}
