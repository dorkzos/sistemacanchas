import { ConfigService } from '@nestjs/config';

/**
 * El secreto JWT es obligatorio: nunca se usa un valor por defecto conocido.
 * El instalador genera uno aleatorio en backend/.env para cada equipo.
 */
export function obtenerJwtSecret(configService: ConfigService): string {
  const secreto = configService.get<string>('JWT_SECRET')?.trim();
  if (!secreto) {
    throw new Error(
      'JWT_SECRET no esta configurado. Define una clave aleatoria larga en backend/.env.',
    );
  }
  return secreto;
}
