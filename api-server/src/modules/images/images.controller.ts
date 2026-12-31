import { Controller, Get, Post, Query, Body, NotFoundException } from '@nestjs/common';
import { ImagesService } from './images.service';
import { ImageDiscoveryService } from './image-discovery.service';
import { StoreImageDto } from './dto/store-image.dto';
import { LinkImageDto } from './dto/link-image.dto';
import { PrismaService } from '../../prisma/prisma.service';

@Controller('images')
export class ImagesController {
  constructor(
    private readonly imagesService: ImagesService,
    private readonly imageDiscoveryService: ImageDiscoveryService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('check-hash')
  async checkHash(@Query('hash') hash: string) {
    return this.imagesService.checkDuplicate(hash);
  }

  @Get('discover')
  async discover(
    @Query('perfumeName') perfumeName: string,
    @Query('brandName') brandName: string,
  ) {
    if (!perfumeName || !brandName) {
      return { found: false, imageUrl: null, message: 'perfumeName and brandName are required' };
    }
    const imageUrl = await this.imageDiscoveryService.findImage(perfumeName, brandName);
    return { found: imageUrl !== null, imageUrl };
  }

  /**
   * Discover and attach an image to an existing perfume in one call.
   * Used by the admin panel "Auto-find Image" button.
   */
  @Post('discover-and-attach')
  async discoverAndAttach(@Body() body: { perfumeId: string; excludeUrl?: string; excludeUrls?: string[] }) {
    const perfume = await this.prisma.perfume.findUnique({
      where: { id: body.perfumeId },
      include: { brand: true, images: true },
    });
    if (!perfume) throw new NotFoundException('Perfume not found');

    const excluded = new Set<string>();
    
    const isFragUrl = (url?: string | null) => {
      if (!url) return false;
      return url.includes('fimgs.net') || url.includes('fragrantica.com');
    };

    let hasFragExclusion = false;

    if (body.excludeUrls && Array.isArray(body.excludeUrls)) {
      for (const url of body.excludeUrls) {
        if (url) {
          excluded.add(url);
          if (isFragUrl(url)) {
            hasFragExclusion = true;
          }
        }
      }
    }

    if (body.excludeUrl) {
      excluded.add(body.excludeUrl);
      if (isFragUrl(body.excludeUrl)) {
        hasFragExclusion = true;
      }
    }

    if (hasFragExclusion && perfume.fragranticaId) {
      await this.prisma.perfume.update({
        where: { id: perfume.id },
        data: { fragranticaId: null },
      });
      perfume.fragranticaId = null;
    }

    for (const img of perfume.images) {
      if (img.sourceUrl) {
        excluded.add(img.sourceUrl);
      }
      if (img.originalPath) {
        excluded.add(img.originalPath);
      }
    }

    const imageUrl = await this.imageDiscoveryService.findImage(
      perfume.name,
      perfume.brand.name,
      perfume.fragranticaId,
      Array.from(excluded),
    );
    if (!imageUrl) {
      return { success: false, imageUrl: null, message: 'No image found from any source' };
    }

    // Mark all existing as non-primary so the new one becomes primary
    await this.prisma.perfumeImage.updateMany({
      where: { perfumeId: perfume.id, isPrimary: true },
      data: { isPrimary: false },
    });

    const image = await this.prisma.perfumeImage.create({
      data: {
        perfumeId: perfume.id,
        originalPath: imageUrl,
        mediumPath: imageUrl,
        thumbnailPath: imageUrl,
        sourceUrl: imageUrl,
        imageHash: Buffer.from(imageUrl).toString('base64').slice(0, 64),
        isPrimary: true,
      },
    });

    return { success: true, imageUrl, image };
  }

  @Post()
  async storeImage(@Body() dto: StoreImageDto) {
    return this.imagesService.storeImageRecord(dto);
  }

  @Post('link')
  async linkImage(@Body() dto: LinkImageDto) {
    return this.imagesService.linkExistingImage(dto);
  }
}
