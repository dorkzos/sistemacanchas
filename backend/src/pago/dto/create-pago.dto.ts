import { IsEnum, IsIn, IsInt, IsOptional, IsPositive } from 'class-validator';
import { PagoEstado, PagoMetodo } from '../pago.enums';

export class CreatePagoDto {
  @IsInt()
  @IsPositive()
  id_reserva: number;

  @IsEnum(PagoMetodo)
  metodo: PagoMetodo;

  /** Solo habilitado para pruebas locales; la interfaz normal no envía estados. */
  @IsOptional()
  @IsIn([PagoEstado.APROBADO, PagoEstado.RECHAZADO, PagoEstado.ERROR])
  simulateResult?: PagoEstado.APROBADO | PagoEstado.RECHAZADO | PagoEstado.ERROR;
}
