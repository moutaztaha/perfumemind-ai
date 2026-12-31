import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const perfumes = await prisma.perfume.findMany({
    where: {
      name: { contains: 'Black Opium', mode: 'insensitive' },
    },
    include: {
      brand: true,
      images: true,
    },
  });

  for (const p of perfumes) {
    console.log(`Perfume: [${p.id}] ${p.brand.name} - ${p.name}`);
    console.log(`Images:`);
    for (const img of p.images) {
      console.log(`  - [${img.id}] url=${img.originalPath} source=${img.sourceUrl}`);
    }
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
