import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminTaxonomyService } from './admin-taxonomy.service';
import { TriggerJobDto } from './dto/trigger-job.dto';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { AdminGuard } from '../../common/guards/admin.guard';

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly taxonomyService: AdminTaxonomyService,
  ) {}

  @Get('stats')
  getStats() {
    return this.adminService.getStats();
  }

  @Get('jobs/active')
  getActiveJobs() {
    return this.adminService.getActiveJobs();
  }

  @Get('jobs')
  getJobs(@Query() query: PaginationDto) {
    return this.adminService.getJobs(query);
  }

  @Post('jobs/trigger')
  triggerJob(@Body() dto: TriggerJobDto) {
    return this.adminService.triggerJob(dto.type);
  }

  @Get('crawler/settings')
  getCrawlerSettings() {
    return this.adminService.getCrawlerSettings();
  }

  @Post('crawler/settings')
  updateCrawlerSettings(@Body() body: { autoCrawl: boolean; intervalMinutes: number }) {
    return this.adminService.updateCrawlerSettings(body);
  }

  @Get('crawl-logs')
  getCrawlLogs(@Query() query: PaginationDto) {
    return this.adminService.getCrawlLogs(query);
  }

  @Get('failed-jobs')
  getFailedJobs(@Query() query: PaginationDto) {
    return this.adminService.getFailedJobs(query);
  }

  @Post('perfumes/:id/reprocess')
  reprocessPerfume(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.reprocessPerfume(id);
  }

  @Post('perfumes/:id/discover-alternatives')
  discoverAlternatives(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.discoverAlternatives(id);
  }

  @Get('perfumes/:id/alternatives')
  getAlternatives(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getAlternatives(id);
  }

  @Put('perfumes/:perfumeId/image/:imageId/verify')
  setImageVerified(
    @Param('perfumeId', ParseUUIDPipe) perfumeId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @Body() body: { verified: boolean },
  ) {
    return this.adminService.setImageVerified(perfumeId, imageId, body.verified);
  }

  @Put('perfumes/:id/notes')
  updateNotes(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { top?: string[]; middle?: string[]; base?: string[] },
  ) {
    return this.adminService.updatePerfumeNotes(id, body);
  }

  @Post('perfumes/bulk')
  bulkAction(
    @Body()
    body: {
      action: 'enrich' | 'discover-image' | 'delete';
      perfumeIds: string[];
    },
  ) {
    return this.adminService.bulkPerfumeAction(body.action, body.perfumeIds);
  }

  // ─── Brand management ────────────────────────────────────────────────

  @Get('brands')
  listBrands() {
    return this.taxonomyService.listBrands();
  }

  @Put('brands/:id')
  renameBrand(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { name: string },
  ) {
    return this.taxonomyService.renameBrand(id, body.name);
  }

  @Post('brands/merge')
  mergeBrands(@Body() body: { sourceId: string; targetId: string }) {
    return this.taxonomyService.mergeBrands(body.sourceId, body.targetId);
  }

  @Post('brands/:id/delete')
  deleteBrand(@Param('id', ParseUUIDPipe) id: string) {
    return this.taxonomyService.deleteBrand(id);
  }

  // ─── Note management ─────────────────────────────────────────────────

  @Get('notes')
  listNotes(@Query('q') query?: string) {
    return this.taxonomyService.listNotes(query);
  }

  @Put('notes/:id')
  renameNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { name: string },
  ) {
    return this.taxonomyService.renameNote(id, body.name);
  }

  @Post('notes/merge')
  mergeNotes(@Body() body: { sourceId: string; targetId: string }) {
    return this.taxonomyService.mergeNotes(body.sourceId, body.targetId);
  }

  @Post('notes/:id/delete')
  deleteNote(@Param('id', ParseUUIDPipe) id: string) {
    return this.taxonomyService.deleteNote(id);
  }
}
