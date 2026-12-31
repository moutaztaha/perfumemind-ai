import { Controller, Get, Param, Query } from '@nestjs/common';
import { GraphQueryService } from './graph-query.service';
import { IsOptional, IsInt, Min, Max } from 'class-validator';
import { Transform } from 'class-transformer';

class GraphQueryDto {
  @IsOptional()
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  @Max(5)
  depth?: number;

  @IsOptional()
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

@Controller('perfumes')
export class GraphController {
  constructor(private readonly graphQueryService: GraphQueryService) {}

  @Get(':id/graph')
  async getGraph(
    @Param('id') id: string,
    @Query() query: GraphQueryDto,
  ) {
    return this.graphQueryService.getRelationshipGraph(
      id,
      query.depth,
      query.limit,
    );
  }
}
