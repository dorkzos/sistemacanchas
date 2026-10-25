import {
  IsBoolean,
  IsInt,
  IsMilitaryTime,
  IsOptional,
  IsPositive,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';

/**
 * Acepta dos formas:
 *  - { codHorario } para vincular una franja ya existente (contrato previo).
 *  - { diaSemana, horaInicio, horaFin } para crear/vincular una franja del día.
 */
export class AsignarHorarioDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  codHorario?: number;

  @ValidateIf((dto: AsignarHorarioDto) => dto.codHorario === undefined)
  @Type(() => Number)
  @IsInt({ message: 'diaSemana debe ser un entero entre 1 y 7' })
  @Min(1, { message: 'diaSemana debe estar entre 1 (lunes) y 7 (domingo)' })
  @Max(7, { message: 'diaSemana debe estar entre 1 (lunes) y 7 (domingo)' })
  diaSemana?: number;

  @ValidateIf((dto: AsignarHorarioDto) => dto.codHorario === undefined)
  @IsMilitaryTime({ message: 'horaInicio debe tener formato HH:mm' })
  horaInicio?: string;

  @ValidateIf((dto: AsignarHorarioDto) => dto.codHorario === undefined)
  @IsMilitaryTime({ message: 'horaFin debe tener formato HH:mm' })
  horaFin?: string;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
