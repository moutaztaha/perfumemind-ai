import { Controller, Get, Post, Put, Delete, Body, Param } from '@nestjs/common';
import { ScentProfileService } from './scent-profile.service';
import { IsString, IsNotEmpty, IsOptional, IsNumber, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

class AddHistoryDto {
  @IsString()
  @IsNotEmpty()
  perfumeId!: string;

  @IsNumber()
  @Min(1)
  @Max(10)
  @Type(() => Number)
  rating!: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

class UpdateHistoryDto {
  @IsNumber()
  @Min(1)
  @Max(10)
  @IsOptional()
  @Type(() => Number)
  rating?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

@Controller('scent-profile')
export class ScentProfileController {
  constructor(private readonly scentProfileService: ScentProfileService) {}

  @Post('history')
  async addHistory(@Body() dto: AddHistoryDto) {
    return this.scentProfileService.addHistory(dto);
  }

  @Get('history')
  async getHistory() {
    return this.scentProfileService.getHistory();
  }

  @Put('history/:id')
  async updateHistory(@Param('id') id: string, @Body() dto: UpdateHistoryDto) {
    return this.scentProfileService.updateHistory(id, dto);
  }

  @Delete('history/:id')
  async deleteHistory(@Param('id') id: string) {
    return this.scentProfileService.deleteHistory(id);
  }

  @Get('analysis')
  async getAnalysis() {
    return this.scentProfileService.getScentProfileAnalysis();
  }
}
