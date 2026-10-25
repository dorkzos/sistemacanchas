import type { ValueTransformer } from 'typeorm';

/**
 * PostgreSQL devuelve numeric como string para no perder precision. El
 * contrato HTTP del sistema exige montos numericos con dos decimales como
 * maximo; la conversion se hace al leer la fila, no en cada controlador.
 */
export const numericTransformer: ValueTransformer = {
  to: (valor: number | null | undefined) => valor,
  from: (valor: string | number | null | undefined) => {
    if (valor === null || valor === undefined) return valor;
    const convertido = Number(valor);
    return Number.isFinite(convertido) ? convertido : 0;
  },
};
