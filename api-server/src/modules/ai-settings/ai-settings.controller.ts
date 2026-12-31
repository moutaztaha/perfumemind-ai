import { Controller, Get, Put, Post, Body, Query, NotFoundException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AiSettingsService } from './ai-settings.service';
import { CreateAiSettingsDto, TestConnectionDto } from './ai-settings.dto';

@ApiTags('AI Settings')
@Controller('ai-settings')
export class AiSettingsController {
  constructor(private readonly aiSettingsService: AiSettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Get active AI provider settings (masked API key)' })
  @ApiResponse({ status: 200, description: 'Settings retrieved' })
  async getSettings(@Query('provider') provider?: string) {
    const settings = await this.aiSettingsService.getSettings(provider);
    if (!settings && provider) {
      throw new NotFoundException(`No AI settings found for provider: ${provider}`);
    }
    return settings;
  }

  @Put()
  @ApiOperation({ summary: 'Create or update AI provider settings' })
  @ApiResponse({ status: 200, description: 'Settings updated successfully' })
  async upsertSettings(@Body() dto: CreateAiSettingsDto) {
    return this.aiSettingsService.upsertSettings(dto);
  }

  @Post('test')
  @ApiOperation({ summary: 'Test connection parameters' })
  @ApiResponse({ status: 200, description: 'Test executed successfully' })
  async testConnection(@Body() dto: TestConnectionDto) {
    return this.aiSettingsService.testConnection(dto);
  }

  @Get('decrypted')
  @ApiOperation({ summary: 'Get active AI settings with decrypted API key (Internal use only)' })
  @ApiResponse({ status: 200, description: 'Decrypted settings retrieved' })
  async getDecryptedSettings() {
    const settings = await this.aiSettingsService.getDecryptedSettings();
    if (!settings) {
      throw new NotFoundException('No active AI settings configuration found');
    }
    return settings;
  }
}
