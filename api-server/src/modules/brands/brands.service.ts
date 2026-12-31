import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PaginationDto, PaginatedResponse } from '../../common/dto/pagination.dto';

@Injectable()
export class BrandsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(isArabic?: boolean) {
    const where = isArabic !== undefined ? { isArabic } : {};

    const brands = await this.prisma.brand.findMany({
      where,
      include: {
        _count: {
          select: { perfumes: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    return brands;
  }

  async findBySlug(slug: string, pagination: PaginationDto): Promise<{
    brand: any;
    perfumes: PaginatedResponse<any>;
  }> {
    const brand = await this.prisma.brand.findUnique({
      where: { slug },
      include: {
        _count: {
          select: { perfumes: true },
        },
      },
    });

    if (!brand) {
      throw new NotFoundException(`Brand with slug "${slug}" not found`);
    }

    const [perfumes, total] = await Promise.all([
      this.prisma.perfume.findMany({
        where: { brandId: brand.id },
        include: {
          brand: true,
          notes: {
            include: { note: true },
            where: { layer: 'TOP' },
            take: 3,
          },
          images: {
            where: { isPrimary: true },
            take: 1,
          },
        },
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.perfume.count({
        where: { brandId: brand.id },
      }),
    ]);

    return {
      brand,
      perfumes: {
        items: perfumes,
        total,
        page: pagination.page ?? 1,
        limit: pagination.limit ?? 20,
        totalPages: Math.ceil(total / (pagination.limit ?? 20)),
      },
    };
  }
}
