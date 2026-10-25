import { Type } from 'class-transformer';
import {
  IsInt,
  IsMilitaryTime,
  IsNotEmpty,
  IsPositive,
  IsString,
  Matches,
} from 'class-validator';

/** Contrato nuevo del módulo de reservas (una cancha por reserva). */
export class CreateReservaClienteDto {
  @Type(() => Number)
  @IsInt({ message: 'canchaId debe ser un entero' })
  @IsPositive({ message: 'canchaId debe ser mayor que cero' })
  canchaId: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'fecha debe tener formato YYYY-MM-DD',
  })
  fecha: string;

  @IsNotEmpty({ message: 'horaInicio es obligatoria' })
  @IsMilitaryTime({ message: 'horaInicio debe tener formato HH:mm' })
  horaInicio: string;

  @IsNotEmpty({ message: 'horaFin es obligatoria' })
  @IsMilitaryTime({ message: 'horaFin debe tener formato HH:mm' })
  horaFin: string;
}
