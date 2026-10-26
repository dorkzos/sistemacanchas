import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class VerificarPagoDto {
  @IsBoolean({ message: 'aprobado debe ser booleano' })
  aprobado: boolean;

  @IsOptional()
  @IsString({ message: 'La observación debe ser texto' })
  @MaxLength(500, { message: 'La observación no puede superar 500 caracteres' })
  observacion?: string;
}
