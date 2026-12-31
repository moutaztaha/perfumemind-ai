import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const port = process.env.IMAGE_SERVICE_PORT || 4003;
  await app.listen(port);
  console.log(`PerfumeMind Image Service running on port ${port}`);
}

bootstrap();
