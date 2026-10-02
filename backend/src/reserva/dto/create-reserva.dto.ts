import {
  IsDateString,
  IsMilitaryTime,
  IsNotEmpty,
  IsNumber, IsArray, ValidateNested, IsUUID
} from 'class-validator';
import { IsOptional } from 'class-validator';

import { Type } from 'class-transformer';

class DetalleReservaDto {
  @IsNumber()
  @IsNotEmpty({ message: 'El codigo de la cancha es obligatorio' })
  codCancha: number;

  @IsMilitaryTime({ message: 'La hora de inicio debe tener formato HH:mm' })
  @IsNotEmpty({ message: 'La hora de inicio es obligatorio' })
  hora_inicio: string;

  @IsMilitaryTime({ message: 'La hora de fin debe tener formato HH:mm' })
  @IsNotEmpty({ message: 'La hora de fin es obligatorio' })
  hora_fin: string;
}


export class CreateReservaDto {
  @IsUUID('all', { message: 'El ID del cliente debe ser un UUID válido' })
  @IsNotEmpty({ message: 'El id del cliente es obligatorio' })
  id_usuario: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DetalleReservaDto)
  @IsNotEmpty({ message: 'enviar al menos un detalle de reserva' })
  detalles: DetalleReservaDto[];

  @IsOptional()
  @IsDateString({}, { message: 'La fecha de reserva debe tener formato ISO válido' })
  fecha_reserva?: string;
}
