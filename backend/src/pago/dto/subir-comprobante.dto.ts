import { IsOptional, IsString, MaxLength } from 'class-validator';

export class SubirComprobanteDto {
  @IsOptional()
  @IsString()
  @MaxLength(150, { message: 'La referencia no puede superar 150 caracteres' })
  referencia?: string;
}
