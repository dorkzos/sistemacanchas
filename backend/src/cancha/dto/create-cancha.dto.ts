import {
  IsString,
  IsNotEmpty,
  IsNumber,
  Min,
  IsOptional,
  IsIn,
  MaxLength,
} from 'class-validator';

export class CreateCanchaDto {
  @IsString()
  @IsNotEmpty({ message: 'El nombre de la cancha es obligatorio' })
  @MaxLength(100)
  nombreCancha: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  descripcion?: string | null;

  @IsString()
  @IsNotEmpty({ message: 'El tipo de cancha es obligatorio' })
  @MaxLength(50)
  tipoCancha: string;

  @IsString()
  @IsNotEmpty({ message: 'El tipo de suelo es obligatorio' })
  @MaxLength(50)
  tipoSuelo: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01, { message: 'El precio por hora debe ser mayor que cero' })
  precioHora: number;

  @IsOptional()
  @IsIn(['SI', 'NO'], { message: 'cubierta debe ser "SI" o "NO"' })
  cubierta?: string;

  // El estado inicial normalmente lo define el sistema (Disponible),
  // pero se deja opcional por si el administrador quiere fijarlo.
  @IsOptional()
  @IsIn(['Disponible', 'Mantenimiento', 'Inactiva'], {
    message: 'estado debe ser Disponible, Mantenimiento o Inactiva',
  })
  estado?: string;

  // Imagen de la cancha (data URL en base64 o URL externa)
  @IsOptional()
  @IsString()
  imagenUrl?: string | null;
}