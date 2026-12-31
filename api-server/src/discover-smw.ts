import { PrismaClient } from '@prisma/client';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { AdminService } from './modules/admin/admin.service';

const prisma = new PrismaClient();

async function main() {
  const smw = await prisma.perfume.findFirst({
    where: { name: { contains: 'Silver Mountain Water', mode: 'insensitive' } },
    include: { brand: true }
  });

  if (!smw) {
    console.log('Silver Mountain Water not found in database.');
    return;
  }

  console.log(`Found: [${smw.id}] ${smw.brand.name} - ${smw.name}`);

  const clones = await prisma.cloneRelation.findMany({
    where: {
      OR: [
        { originalId: smw.id },
        { cloneId: smw.id }
      ]
    },
    include: {
      original: true,
      clone: true
    }
  });

  console.log(`Clones count: ${clones.length}`);
  for (const c of clones) {
    console.log(`- Clone: ${c.clone.name} (Original: ${c.original.name})`);
  }

  if (clones.length === 0) {
    console.log('Triggering discoverAlternatives programmatically...');
    const app = await NestFactory.createApplicationContext(AppModule);
    const adminService = app.get(AdminService);
    try {
      const result = await adminService.discoverAlternatives(smw.id);
      console.log('Successfully discovered and linked clones:', result);
    } catch (err: any) {
      console.error('Error running discoverAlternatives:', err);
    } finally {
      await app.close();
    }
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
