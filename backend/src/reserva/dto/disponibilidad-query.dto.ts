import { Type } from 'class-transformer';
import { IsInt, IsPositive, IsString, Matches } from 'class-validator';

export class DisponibilidadQueryDto {
  @Type(() => Number)
  @IsInt({ message: 'canchaId debe ser un entero' })
  @IsPositive({ message: 'canchaId debe ser mayor que cero' })
  canchaId: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'fecha debe tener formato YYYY-MM-DD',
  })
  fecha: string;
}
