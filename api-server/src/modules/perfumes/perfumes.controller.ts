import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { PerfumesService } from './perfumes.service';
import { CreatePerfumeDto } from './dto/create-perfume.dto';
import { UpdatePerfumeDto } from './dto/update-perfume.dto';
import { PerfumeListQueryDto } from './dto/perfume-query.dto';

@Controller('perfumes')
export class PerfumesController {
  constructor(private readonly perfumesService: PerfumesService) {}

  @Get()
  findAll(@Query() query: PerfumeListQueryDto) {
    return this.perfumesService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.perfumesService.findOne(id);
  }

  @Get(':id/similar')
  findSimilar(@Param('id', ParseUUIDPipe) id: string) {
    return this.perfumesService.findSimilar(id);
  }

  @Get(':id/clones')
  findClones(@Param('id', ParseUUIDPipe) id: string) {
    return this.perfumesService.findClones(id);
  }

  @Get(':id/ai-overview')
  getAiOverview(@Param('id', ParseUUIDPipe) id: string) {
    return this.perfumesService.getAiOverview(id);
  }

  @Post()
  create(@Body() dto: CreatePerfumeDto) {
    return this.perfumesService.create(dto);
  }

  @Put(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePerfumeDto,
  ) {
    return this.perfumesService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.perfumesService.remove(id);
  }

  @Post(':id/image')
  addImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { imageUrl: string; isPrimary?: boolean },
  ) {
    return this.perfumesService.addImage(id, body.imageUrl, body.isPrimary);
  }

  @Delete(':id/image/:imageId')
  removeImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ) {
    return this.perfumesService.removeImage(id, imageId);
  }
}
