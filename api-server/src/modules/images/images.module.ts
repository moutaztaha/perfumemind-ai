import { Module } from '@nestjs/common';
import { ImagesController } from './images.controller';
import { ImagesService } from './images.service';
import { ImageDiscoveryService } from './image-discovery.service';

@Module({
  controllers: [ImagesController],
  providers: [ImagesService, ImageDiscoveryService],
  exports: [ImagesService, ImageDiscoveryService],
})
export class ImagesModule {}
