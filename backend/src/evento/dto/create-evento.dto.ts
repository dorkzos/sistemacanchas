import { IsArray, IsDateString, IsEnum, IsMilitaryTime, IsNotEmpty, IsOptional, IsString, IsInt, MaxLength, Min } from 'class-validator';
import { EstadoEvento } from '../estado-evento.enum';

export class CreateEventoDto {
  @IsString() @IsNotEmpty() @MaxLength(150)
  nombre: string;

  @IsOptional() @IsString()
  descripcion?: string;

  @IsString() @IsNotEmpty() @MaxLength(100)
  tipo_evento: string;

  @IsDateString() fecha_inicio: string;
  @IsDateString() fecha_fin: string;
  @IsMilitaryTime() hora_inicio: string;
  @IsMilitaryTime() hora_fin: string;

  @IsOptional() @IsEnum(EstadoEvento)
  estado?: EstadoEvento;

  @IsOptional() @IsArray() @IsInt({ each: true }) @Min(1, { each: true })
  cod_canchas?: number[];
}
