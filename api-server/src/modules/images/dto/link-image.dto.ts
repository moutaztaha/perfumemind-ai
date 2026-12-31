import { IsNotEmpty, IsUUID } from 'class-validator';

export class LinkImageDto {
  @IsUUID()
  @IsNotEmpty()
  perfumeId!: string;

  @IsUUID()
  @IsNotEmpty()
  existingImageId!: string;
}
