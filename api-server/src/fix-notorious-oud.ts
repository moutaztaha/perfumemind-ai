import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { PrismaService } from './prisma/prisma.service';
import { AdminService } from './modules/admin/admin.service';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const prisma = app.get(PrismaService);
  const adminService = app.get(AdminService);
  
  try {
    console.log('Fixing Oud Wood brand first (reverting accident)...');
    await prisma.perfume.update({
      where: { id: '8b9cc021-c02c-45c9-99c3-652f13bd16b1' },
      data: {
        brandId: 'ad3f185c-5b56-41c9-a0fa-3173ea6c292f' // Tom Ford
      }
    });
    console.log('Reverted Oud Wood successfully!');

    console.log('Fixing Notorious Oud brand...');
    
    // Find or create D.S. & Durga brand
    let brand = await prisma.brand.findFirst({
      where: { name: { contains: 'Durga', mode: 'insensitive' } }
    });
    
    if (!brand) {
      console.log('Creating brand D.S. & Durga...');
      brand = await prisma.brand.create({
        data: {
          name: 'D.S. & Durga',
          slug: 'ds-durga'
        }
      });
    }
    
    console.log('Brand is:', brand.name, 'ID:', brand.id);
    
    // Update the perfume record (30910f68-ac0c-41cb-9e61-0dd7603c4a64)
    await prisma.perfume.update({
      where: { id: '30910f68-ac0c-41cb-9e61-0dd7603c4a64' },
      data: {
        brandId: brand.id
      }
    });
    
    console.log('Perfume brand updated successfully!');
    
    // Delete all images for this perfume
    await prisma.perfumeImage.deleteMany({
      where: { perfumeId: '30910f68-ac0c-41cb-9e61-0dd7603c4a64' }
    });
    
    console.log('Deleted wrong images. Running re-enrichment...');
    
    // Run AI re-enrichment
    const enrichRes = await adminService.reprocessPerfume('30910f68-ac0c-41cb-9e61-0dd7603c4a64');
    console.log('Enrichment success:', enrichRes);
    
  } catch (err) {
    console.error(err);
  } finally {
    await app.close();
  }
}

bootstrap();
