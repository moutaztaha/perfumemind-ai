import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Check Versace Man Eau Fraiche clones
  const versaceClones = await prisma.cloneRelation.findMany({
    where: {
      OR: [
        { originalId: 'b7a6e993-3fe7-4a72-a81e-37103aadf256' },
        { cloneId: 'b7a6e993-3fe7-4a72-a81e-37103aadf256' }
      ]
    },
    include: {
      original: { include: { brand: true } },
      clone: { include: { brand: true } }
    }
  });

  const versaceSimilarities = await prisma.similarityRelation.findMany({
    where: {
      OR: [
        { fromPerfumeId: 'b7a6e993-3fe7-4a72-a81e-37103aadf256' },
        { toPerfumeId: 'b7a6e993-3fe7-4a72-a81e-37103aadf256' }
      ]
    },
    include: {
      fromPerfume: { include: { brand: true } },
      toPerfume: { include: { brand: true } }
    }
  });

  console.log('--- Versace Man Eau Fraiche Clone Relations ---');
  console.dir(versaceClones, { depth: null });
  console.log('\n--- Versace Man Eau Fraiche Similarity Relations ---');
  console.dir(versaceSimilarities, { depth: null });

  // Check Lalique White and Perry Ellis 360 Red relations
  const otherRelations = await prisma.cloneRelation.findMany({
    where: {
      OR: [
        { original: { name: { contains: 'Lalique White', mode: 'insensitive' } } },
        { clone: { name: { contains: 'Lalique White', mode: 'insensitive' } } },
        { original: { name: { contains: '360° Red', mode: 'insensitive' } } },
        { clone: { name: { contains: '360° Red', mode: 'insensitive' } } }
      ]
    },
    include: {
      original: { include: { brand: true } },
      clone: { include: { brand: true } }
    }
  });

  console.log('\n--- Lalique White & Perry Ellis 360° Red Clone Relations ---');
  console.dir(otherRelations, { depth: null });
}

main().catch(console.error).finally(() => prisma.$disconnect());
