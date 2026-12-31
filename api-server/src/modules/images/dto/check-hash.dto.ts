import { IsString, IsNotEmpty } from 'class-validator';

export class CheckHashDto {
  @IsString()
  @IsNotEmpty()
  hash!: string;
}
