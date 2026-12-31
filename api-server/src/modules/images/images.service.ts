import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { StoreImageDto } from './dto/store-image.dto';
import { LinkImageDto } from './dto/link-image.dto';

@Injectable()
export class ImagesService {
  constructor(private readonly prisma: PrismaService) {}

  async checkDuplicate(hash: string) {
    const image = await this.prisma.perfumeImage.findFirst({
      where: { imageHash: hash },
    });

    if (!image) {
      throw new NotFoundException('Image not found with this hash');
    }

    return image;
  }

  async storeImageRecord(dto: StoreImageDto) {
    const perfume = await this.prisma.perfume.findUnique({
      where: { id: dto.perfumeId },
    });

    if (!perfume) {
      throw new NotFoundException('Perfume not found');
    }

    if (dto.isPrimary) {
      await this.prisma.perfumeImage.updateMany({
        where: { perfumeId: dto.perfumeId, isPrimary: true },
        data: { isPrimary: false },
      });
    }

    return this.prisma.perfumeImage.create({
      data: {
        perfumeId: dto.perfumeId,
        originalPath: dto.originalPath,
        mediumPath: dto.mediumPath,
        thumbnailPath: dto.thumbnailPath,
        sourceUrl: dto.sourceUrl ?? null,
        imageHash: dto.imageHash,
        isPrimary: dto.isPrimary ?? true,
      },
    });
  }

  async linkExistingImage(dto: LinkImageDto) {
    const perfume = await this.prisma.perfume.findUnique({
      where: { id: dto.perfumeId },
    });

    if (!perfume) {
      throw new NotFoundException('Perfume not found');
    }

    const existingImage = await this.prisma.perfumeImage.findUnique({
      where: { id: dto.existingImageId },
    });

    if (!existingImage) {
      throw new NotFoundException('Existing image not found');
    }

    return this.prisma.perfumeImage.create({
      data: {
        perfumeId: dto.perfumeId,
        originalPath: existingImage.originalPath,
        mediumPath: existingImage.mediumPath,
        thumbnailPath: existingImage.thumbnailPath,
        sourceUrl: existingImage.sourceUrl,
        imageHash: existingImage.imageHash,
        isPrimary: true,
      },
    });
  }
}
