import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
} from 'class-validator';
import { ESTADOS_RESERVA, EstadoReserva } from '../reserva.constants';

export class ListarReservasQueryDto {
  @IsOptional()
  @IsIn(ESTADOS_RESERVA, { message: 'El estado no es válido' })
  estado?: EstadoReserva;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'fecha debe tener formato YYYY-MM-DD',
  })
  fecha?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'canchaId debe ser un entero' })
  @IsPositive({ message: 'canchaId debe ser mayor que cero' })
  canchaId?: number;
}
