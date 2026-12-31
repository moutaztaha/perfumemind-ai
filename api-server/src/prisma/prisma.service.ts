import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    // Read DATABASE_URL at construction time — by this point ConfigModule
    // has already populated process.env via envFilePath in AppModule
    const dbUrl = process.env.DATABASE_URL;

    if (!dbUrl) {
      throw new Error(
        'DATABASE_URL environment variable is not set. ' +
        'Check that api-server/.env exists and contains DATABASE_URL.',
      );
    }

    super({
      datasources: {
        db: { url: dbUrl },
      },
      log: process.env.NODE_ENV === 'development'
        ? ['warn', 'error']
        : ['error'],
    });

    // Intercept perfumeImage.create calls to download remote images locally
    const originalCreate = this.perfumeImage.create;
    this.perfumeImage.create = (async (args: any) => {
      const data = args.data;
      if (data) {
        if (data.originalPath) data.originalPath = await this.downloadImageLocally(data.originalPath);
        if (data.mediumPath) data.mediumPath = await this.downloadImageLocally(data.mediumPath);
        if (data.thumbnailPath) data.thumbnailPath = await this.downloadImageLocally(data.thumbnailPath);
      }
      return originalCreate.call(this.perfumeImage, args);
    }) as any;
  }

  private async downloadImageLocally(url: string): Promise<string> {
    if (!url || !url.startsWith('http') || url.includes('localhost:4000/uploads')) {
      return url;
    }

    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) {
        this.logger.warn(`Failed to download image from ${url}: status ${response.status}`);
        return url;
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      
      let ext = '.jpg';
      const parsedUrl = new URL(url);
      const parsedExt = path.extname(parsedUrl.pathname);
      if (parsedExt && ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg'].includes(parsedExt.toLowerCase())) {
        ext = parsedExt.toLowerCase();
      }

      const hash = crypto.createHash('md5').update(url).digest('hex');
      const filename = `${hash}${ext}`;
      
      const uploadDir = path.join(process.cwd(), 'uploads');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }

      const filePath = path.join(uploadDir, filename);
      await fs.promises.writeFile(filePath, buffer);

      const port = process.env.API_PORT || '4000';
      return `http://localhost:${port}/uploads/${filename}`;
    } catch (error) {
      this.logger.warn(`Failed to download image from ${url}: ${error instanceof Error ? error.message : String(error)}`);
      return url;
    }
  }

  async onModuleInit() {
    await this.$connect();
    this.logger.log('Database connected successfully');
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
