import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { PrismaService } from './prisma/prisma.service';

function normalizePerfumeName(name: string, brandName: string): string {
  let normalized = name.toLowerCase();
  const brandLower = brandName.toLowerCase();
  
  if (normalized.startsWith(brandLower)) {
    normalized = normalized.slice(brandLower.length);
  }
  
  return normalized
    .replace(/\b(eau de parfum|eau de toilette|eau de cologne|parfum|edp|edt|cologne|extrait de parfum|extrait|pure parfum|intense|l'eau|eau|pour homme|pour femme|for men|for women|men|women|unisex)\b/gi, '')
    .replace(/[^a-z0-9]/gi, '')
    .trim();
}

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const prisma = app.get(PrismaService);
  
  try {
    console.log('Fetching all perfumes to check for duplicates...');
    const perfumes = await prisma.perfume.findMany({
      include: {
        brand: true,
        images: true,
        notes: true,
        reviews: true,
        accords: true
      }
    });
    
    console.log(`Found ${perfumes.length} total perfumes in database.`);
    
    // Group perfumes by brand and concentration
    const groups: Record<string, typeof perfumes> = {};
    for (const p of perfumes) {
      const key = `${p.brandId}_${p.concentration}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(p);
    }
    
    let mergedCount = 0;
    
    for (const [, list] of Object.entries(groups)) {
      if (list.length < 2) continue;
      
      // Look for duplicates within this group
      const checkedIds = new Set<string>();
      
      for (let i = 0; i < list.length; i++) {
        const p1 = list[i];
        if (checkedIds.has(p1.id)) continue;
        
        const norm1 = normalizePerfumeName(p1.name, p1.brand.name);
        
        const duplicates: typeof perfumes = [];
        
        for (let j = i + 1; j < list.length; j++) {
          const p2 = list[j];
          if (checkedIds.has(p2.id)) continue;
          
          const norm2 = normalizePerfumeName(p2.name, p2.brand.name);
          if (norm1 === norm2) {
            duplicates.push(p2);
          }
        }
        
        if (duplicates.length > 0) {
          // We found duplicates! Let's choose the primary record
          // Priority: 1. Has verified image, 2. Has more images, 3. Has more notes, 4. Shorter name (usually standard)
          const candidates = [p1, ...duplicates];
          candidates.sort((a, b) => {
            const aVerified = a.images.some(img => img.imageVerified) ? 1 : 0;
            const bVerified = b.images.some(img => img.imageVerified) ? 1 : 0;
            if (aVerified !== bVerified) return bVerified - aVerified;
            
            if (a.images.length !== b.images.length) return b.images.length - a.images.length;
            if (a.notes.length !== b.notes.length) return b.notes.length - a.notes.length;
            return a.name.length - b.name.length; // shorter name first
          });
          
          const primary = candidates[0];
          const secondaryList = candidates.slice(1);
          
          console.log(`\nFound duplicate group for "${primary.name}" under brand "${primary.brand.name}":`);
          console.log(`  Keeping primary: "${primary.name}" (ID: ${primary.id})`);
          
          for (const duplicate of secondaryList) {
            console.log(`  Merging & Deleting duplicate: "${duplicate.name}" (ID: ${duplicate.id})`);
            
            // Move reviews
            if (duplicate.reviews.length > 0) {
              await prisma.review.updateMany({
                where: { perfumeId: duplicate.id },
                data: { perfumeId: primary.id }
              });
              console.log(`    Moved ${duplicate.reviews.length} reviews`);
            }
            
            // Move images (if primary doesn't have verified image, we can adopt them)
            if (duplicate.images.length > 0) {
              const primaryHasImages = primary.images.length > 0;
              for (const img of duplicate.images) {
                await prisma.perfumeImage.update({
                  where: { id: img.id },
                  data: {
                    perfumeId: primary.id,
                    isPrimary: primaryHasImages ? false : img.isPrimary
                  }
                });
              }
              console.log(`    Moved ${duplicate.images.length} images`);
            }

            // Move user history entries to the primary perfume
            const historyCount = await prisma.userPerfumeHistory.count({ where: { perfumeId: duplicate.id } });
            if (historyCount > 0) {
              // Check if primary already has a history entry — if so, keep the higher-rated one
              const dupHistories = await prisma.userPerfumeHistory.findMany({ where: { perfumeId: duplicate.id } });
              for (const dh of dupHistories) {
                const existingPrimary = await prisma.userPerfumeHistory.findFirst({
                  where: { perfumeId: primary.id },
                });
                if (existingPrimary) {
                  // Keep whichever has the higher rating, delete the other
                  if (dh.rating > existingPrimary.rating) {
                    await prisma.userPerfumeHistory.delete({ where: { id: existingPrimary.id } });
                    await prisma.userPerfumeHistory.update({ where: { id: dh.id }, data: { perfumeId: primary.id } });
                  } else {
                    await prisma.userPerfumeHistory.delete({ where: { id: dh.id } });
                  }
                } else {
                  await prisma.userPerfumeHistory.update({ where: { id: dh.id }, data: { perfumeId: primary.id } });
                }
              }
              console.log(`    Handled ${historyCount} user history entries`);
            }

            // Move clone/similarity relations
            await prisma.cloneRelation.updateMany({ where: { cloneId: duplicate.id }, data: { cloneId: primary.id } }).catch(() => {});
            await prisma.cloneRelation.updateMany({ where: { originalId: duplicate.id }, data: { originalId: primary.id } }).catch(() => {});
            await prisma.similarityRelation.updateMany({ where: { fromPerfumeId: duplicate.id }, data: { fromPerfumeId: primary.id } }).catch(() => {});
            await prisma.similarityRelation.updateMany({ where: { toPerfumeId: duplicate.id }, data: { toPerfumeId: primary.id } }).catch(() => {});

            // Move AI analyses
            await prisma.aIAnalysis.updateMany({ where: { perfumeId: duplicate.id }, data: { perfumeId: primary.id } }).catch(() => {});

            // Move price history
            await prisma.priceHistory.updateMany({ where: { perfumeId: duplicate.id }, data: { perfumeId: primary.id } }).catch(() => {});
            
            // Delete many-to-many junction records for the duplicate
            await prisma.perfumeAccord.deleteMany({ where: { perfumeId: duplicate.id } });
            await prisma.perfumeNote.deleteMany({ where: { perfumeId: duplicate.id } });
            await prisma.perfumeCategory.deleteMany({ where: { perfumeId: duplicate.id } });
            await prisma.perfumeSeason.deleteMany({ where: { perfumeId: duplicate.id } });
            await prisma.perfumeOccasion.deleteMany({ where: { perfumeId: duplicate.id } });
            await prisma.perfumeScentTag.deleteMany({ where: { perfumeId: duplicate.id } });
            await prisma.perfumeDNA.deleteMany({ where: { perfumeId: duplicate.id } });

            // Delete any remaining clone/similarity relations that couldn't be moved (self-referencing conflicts)
            await prisma.cloneRelation.deleteMany({ where: { OR: [{ cloneId: duplicate.id }, { originalId: duplicate.id }] } });
            await prisma.similarityRelation.deleteMany({ where: { OR: [{ fromPerfumeId: duplicate.id }, { toPerfumeId: duplicate.id }] } });
            
            // Delete the duplicate perfume record
            await prisma.perfume.delete({ where: { id: duplicate.id } });
            
            checkedIds.add(duplicate.id);
            mergedCount++;
          }
          
          checkedIds.add(primary.id);
        }
      }
    }
    
    console.log(`\nSuccessfully merged and removed ${mergedCount} duplicate perfumes.`);
    
  } catch (err) {
    console.error(err);
  } finally {
    await app.close();
  }
}

bootstrap();
