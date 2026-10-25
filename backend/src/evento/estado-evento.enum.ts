export enum EstadoEvento {
  PROGRAMADO = 'PROGRAMADO',
  EN_CURSO = 'EN_CURSO',
  FINALIZADO = 'FINALIZADO',
  CANCELADO = 'CANCELADO',
}

export const TRANSICIONES_ESTADO_EVENTO: Record<EstadoEvento, EstadoEvento[]> = {
  [EstadoEvento.PROGRAMADO]: [EstadoEvento.EN_CURSO, EstadoEvento.CANCELADO],
  [EstadoEvento.EN_CURSO]: [EstadoEvento.FINALIZADO, EstadoEvento.CANCELADO],
  [EstadoEvento.FINALIZADO]: [],
  [EstadoEvento.CANCELADO]: [],
};
