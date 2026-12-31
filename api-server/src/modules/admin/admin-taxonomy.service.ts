import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Admin operations on taxonomy data: brands and notes.
 *
 * Both entities are referenced by perfumes via foreign keys, so we use
 * transactions for merges to keep the catalog consistent.
 */
@Injectable()
export class AdminTaxonomyService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Brands ───────────────────────────────────────────────────────────

  async listBrands() {
    return this.prisma.brand.findMany({
      include: { _count: { select: { perfumes: true } } },
      orderBy: { name: 'asc' },
    });
  }

  async renameBrand(id: string, name: string) {
    const brand = await this.prisma.brand.findUnique({ where: { id } });
    if (!brand) throw new NotFoundException(`Brand "${id}" not found`);

    const slug = this.toSlug(name);
    const conflict = await this.prisma.brand.findFirst({
      where: { slug, NOT: { id } },
    });
    if (conflict) {
      throw new BadRequestException(
        `A different brand with slug "${slug}" already exists. Use merge instead.`,
      );
    }

    return this.prisma.brand.update({
      where: { id },
      data: { name, slug, updatedAt: new Date() },
    });
  }

  /**
   * Merge `sourceId` into `targetId`: every perfume pointing at sourceId
   * is repointed at targetId, then the source brand is deleted.
   */
  async mergeBrands(sourceId: string, targetId: string) {
    if (sourceId === targetId) {
      throw new BadRequestException('Cannot merge a brand into itself');
    }

    const [source, target] = await Promise.all([
      this.prisma.brand.findUnique({ where: { id: sourceId } }),
      this.prisma.brand.findUnique({ where: { id: targetId } }),
    ]);
    if (!source) throw new NotFoundException(`Source brand "${sourceId}" not found`);
    if (!target) throw new NotFoundException(`Target brand "${targetId}" not found`);

    return this.prisma.$transaction(async (tx) => {
      // Repoint perfumes (handles unique-constraint violations by skipping
      // the duplicate; we keep the perfume already on the target brand).
      const perfumesOnSource = await tx.perfume.findMany({
        where: { brandId: sourceId },
        select: { id: true, name: true, concentration: true },
      });

      let moved = 0;
      let skipped = 0;
      for (const p of perfumesOnSource) {
        const conflict = await tx.perfume.findFirst({
          where: { brandId: targetId, name: p.name, concentration: p.concentration },
        });
        if (conflict) {
          // Already exists on target — delete the duplicate from source side
          await tx.perfume.delete({ where: { id: p.id } });
          skipped++;
        } else {
          await tx.perfume.update({
            where: { id: p.id },
            data: { brandId: targetId },
          });
          moved++;
        }
      }

      // Delete source brand
      await tx.brand.delete({ where: { id: sourceId } });

      return {
        success: true,
        sourceBrand: source.name,
        targetBrand: target.name,
        perfumesMoved: moved,
        duplicatesRemoved: skipped,
      };
    });
  }

  async deleteBrand(id: string) {
    const brand = await this.prisma.brand.findUnique({
      where: { id },
      include: { _count: { select: { perfumes: true } } },
    });
    if (!brand) throw new NotFoundException(`Brand "${id}" not found`);
    if (brand._count.perfumes > 0) {
      throw new BadRequestException(
        `Brand "${brand.name}" has ${brand._count.perfumes} perfumes. Reassign or delete them first, or use merge.`,
      );
    }
    await this.prisma.brand.delete({ where: { id } });
    return { success: true, deleted: brand.name };
  }

  // ─── Notes ────────────────────────────────────────────────────────────

  async listNotes(query?: string) {
    const where = query ? { name: { contains: query.toLowerCase(), mode: 'insensitive' as const } } : {};
    return this.prisma.note.findMany({
      where,
      include: { _count: { select: { perfumes: true } } },
      orderBy: { name: 'asc' },
      take: 200,
    });
  }

  async renameNote(id: string, name: string) {
    const note = await this.prisma.note.findUnique({ where: { id } });
    if (!note) throw new NotFoundException(`Note "${id}" not found`);

    const slug = name.toLowerCase().trim();
    if (!slug) throw new BadRequestException('Note name cannot be empty');

    const conflict = await this.prisma.note.findFirst({
      where: { name: slug, NOT: { id } },
    });
    if (conflict) {
      throw new BadRequestException(
        `A different note named "${slug}" already exists. Use merge instead.`,
      );
    }

    return this.prisma.note.update({
      where: { id },
      data: { name: slug },
    });
  }

  /**
   * Merge `sourceId` into `targetId`: every perfume linked to sourceId is
   * relinked to targetId (preserving layer), duplicates are skipped, then
   * the source note is deleted.
   */
  async mergeNotes(sourceId: string, targetId: string) {
    if (sourceId === targetId) {
      throw new BadRequestException('Cannot merge a note into itself');
    }

    const [source, target] = await Promise.all([
      this.prisma.note.findUnique({ where: { id: sourceId } }),
      this.prisma.note.findUnique({ where: { id: targetId } }),
    ]);
    if (!source) throw new NotFoundException(`Source note "${sourceId}" not found`);
    if (!target) throw new NotFoundException(`Target note "${targetId}" not found`);

    return this.prisma.$transaction(async (tx) => {
      const links = await tx.perfumeNote.findMany({
        where: { noteId: sourceId },
        select: { id: true, perfumeId: true, layer: true },
      });

      let moved = 0;
      let skipped = 0;
      for (const link of links) {
        const exists = await tx.perfumeNote.findFirst({
          where: { perfumeId: link.perfumeId, noteId: targetId, layer: link.layer },
        });
        if (exists) {
          await tx.perfumeNote.delete({ where: { id: link.id } });
          skipped++;
        } else {
          await tx.perfumeNote.update({
            where: { id: link.id },
            data: { noteId: targetId },
          });
          moved++;
        }
      }

      await tx.note.delete({ where: { id: sourceId } });

      return {
        success: true,
        sourceNote: source.name,
        targetNote: target.name,
        linksMoved: moved,
        duplicatesRemoved: skipped,
      };
    });
  }

  async deleteNote(id: string) {
    const note = await this.prisma.note.findUnique({
      where: { id },
      include: { _count: { select: { perfumes: true } } },
    });
    if (!note) throw new NotFoundException(`Note "${id}" not found`);
    if (note._count.perfumes > 0) {
      throw new BadRequestException(
        `Note "${note.name}" is used by ${note._count.perfumes} perfumes. Use merge instead.`,
      );
    }
    await this.prisma.note.delete({ where: { id } });
    return { success: true, deleted: note.name };
  }

  // ─── Helpers ──────────────────────────────────────────────────────────

  private toSlug(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
}
