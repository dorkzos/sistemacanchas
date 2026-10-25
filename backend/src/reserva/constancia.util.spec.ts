import type { EntityManager } from 'typeorm';
import type { Cancha } from '../cancha/cancha.entity';
import type { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { crearConstanciaDesdeReserva } from './constancia.util';
import { ConstanciaReserva } from './entities/constancia-reserva.entity';
import type { Reserva } from './entities/reserva.entity';

function detalle(id: number, cancha: string): DetalleReserva {
  return {
    id_detalle: id,
    hora_inicio: '18:00:00',
    hora_fin: '20:00:00',
    subtotal: 160,
    precioHora: 80,
    duracionMinutos: 120,
    cancha: {
      codCancha: id,
      nombreCancha: cancha,
      precioHora: 80,
    } as Cancha,
  } as DetalleReserva;
}

function reserva(detalles: DetalleReserva[]): Reserva {
  return {
    id_reserva: 12,
    codigo: 'RES-20991231-ABCDEF',
    fecha: '2099-12-31',
    fecha_reserva: '2099-12-31T12:00:00.000Z',
    estado: 'ACEPTADO',
    total: 160,
    usuario: {
      nombres: 'Ana',
      apellido_paterno: 'Quispe',
      apellido_materno: 'Rojas',
      correo: 'ana@example.com',
    },
    detalles,
  } as unknown as Reserva;
}

function managerDePrueba() {
  const findOne = jest.fn().mockResolvedValue(null);
  const create = jest.fn((
    _entidad: typeof ConstanciaReserva,
    datos: Partial<ConstanciaReserva>,
  ) => Object.assign(new ConstanciaReserva(), datos));
  const save = jest.fn(async (entidad: ConstanciaReserva) => entidad);
  return {
    manager: { findOne, create, save } as unknown as EntityManager,
    findOne,
    create,
    save,
  };
}

describe('crearConstanciaDesdeReserva', () => {
  it('no fabrica una constancia parcial para una reserva historica de varias canchas', async () => {
    const { manager, create } = managerDePrueba();
    const resultado = await crearConstanciaDesdeReserva(
      manager,
      reserva([detalle(1, 'Cancha A'), detalle(2, 'Cancha B')]),
    );

    expect(resultado).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it('crea el snapshot inmutable con el total de la reserva y un codigo CMP', async () => {
    const { manager, save } = managerDePrueba();
    const resultado = await crearConstanciaDesdeReserva(
      manager,
      reserva([detalle(1, 'Cancha Central')]),
    );

    expect(resultado).not.toBeNull();
    expect(resultado?.codigo).toMatch(/^CMP-20991231-[A-F0-9]{6}$/);
    expect(resultado?.clienteNombre).toBe('Ana Quispe Rojas');
    expect(resultado?.clienteCorreo).toBe('ana@example.com');
    expect(resultado?.canchaNombre).toBe('Cancha Central');
    expect(resultado?.fecha).toBe('2099-12-31');
    expect(resultado?.horaInicio).toBe('18:00');
    expect(resultado?.horaFin).toBe('20:00');
    expect(resultado?.duracionMinutos).toBe(120);
    expect(resultado?.precioHora).toBe(80);
    expect(resultado?.total).toBe(160);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
