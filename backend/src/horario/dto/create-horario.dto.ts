import {
  IsBoolean,
  IsMilitaryTime,
  IsNotEmpty,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

// RF-5: Configuración de horarios
export class CreateHorarioDto {
  @IsNotEmpty()
  @IsMilitaryTime({ message: 'hora_inicio debe tener formato HH:mm' })
  horaInicio: string;

  @IsNotEmpty()
  @IsMilitaryTime({ message: 'hora_final debe tener formato HH:mm' })
  horaFinal: string;

  /** 1 = lunes ... 7 = domingo; null/omitido = aplica todos los días. */
  @IsOptional()
  @Type(() => Number)
  @Min(1)
  @Max(7)
  diaSemana?: number | null;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
