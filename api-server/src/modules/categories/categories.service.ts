import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PaginationDto, PaginatedResponse } from '../../common/dto/pagination.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const categories = await this.prisma.category.findMany({
      include: {
        _count: {
          select: { perfumes: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    // Group by CategoryType (SCENT_FAMILY, STYLE, MOOD).
    // Return both the legacy upper-cased keys and the camelCase keys the
    // frontend expects so any existing consumer keeps working.
    const scentFamilies = categories.filter((c) => c.type === 'SCENT_FAMILY');
    const styles = categories.filter((c) => c.type === 'STYLE');
    const moods = categories.filter((c) => c.type === 'MOOD');

    return {
      scentFamilies,
      styles,
      moods,
      SCENT_FAMILY: scentFamilies,
      STYLE: styles,
      MOOD: moods,
    };
  }

  async findBySlug(slug: string, pagination: PaginationDto): Promise<{
    category: any;
    perfumes: PaginatedResponse<any>;
  }> {
    const category = await this.prisma.category.findUnique({
      where: { slug },
      include: {
        _count: {
          select: { perfumes: true },
        },
      },
    });

    if (!category) {
      throw new NotFoundException(`Category with slug "${slug}" not found`);
    }

    const [perfumeCategories, total] = await Promise.all([
      this.prisma.perfumeCategory.findMany({
        where: { categoryId: category.id },
        include: {
          perfume: {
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
          },
        },
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { confidence: 'desc' },
      }),
      this.prisma.perfumeCategory.count({
        where: { categoryId: category.id },
      }),
    ]);

    const perfumes = perfumeCategories.map((pc) => ({
      ...pc.perfume,
      confidence: pc.confidence,
    }));

    return {
      category,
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
