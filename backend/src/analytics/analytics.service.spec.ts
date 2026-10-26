import { ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AnalyticsService } from './analytics.service';

describe('AnalyticsService', () => {
  const rango = { desde: '2026-09-01', hasta: '2026-09-30' };
  let query: jest.Mock;
  let service: AnalyticsService;

  beforeEach(() => {
    query = jest.fn();
    service = new AnalyticsService({ query } as unknown as DataSource);
  });

  it('calcula el KPI de ingresos solo con pagos aprobados del período', async () => {
    query
      .mockResolvedValueOnce([{ total: 12 }])
      .mockResolvedValueOnce([{ total: 4 }])
      .mockResolvedValueOnce([{ total: 8 }])
      .mockResolvedValueOnce([{ total: '275.50' }])
      .mockResolvedValueOnce([{ total: '5' }])
      .mockResolvedValueOnce([{ total: '180.00' }])
      .mockResolvedValueOnce([{ total: '2' }])
      .mockResolvedValueOnce([{ total: '4', aprobados: '3' }]);

    const resultado = await service.dashboard(rango);

    expect(resultado.indicadores.ingresos).toBe(275.5);
    expect(resultado.comparacion.reservas.variacionPorcentual).toBe(60);
    expect(resultado.tasas.cancelacion).toBe(20);
    expect(resultado.tasas.aprobacionPagos).toBe(75);
    expect(query.mock.calls[3][0]).toContain("p.estado = 'APROBADO'");
    expect(query.mock.calls[3][0]).toContain('p.fecha_pago::date BETWEEN');
  });

  it('cuenta clientes por rol y no incluye usuarios administrativos con reservas', async () => {
    query.mockResolvedValueOnce([{ total: '9', clientes_activos: '3' }]);

    await expect(service.clientes(rango)).resolves.toMatchObject({ totalReservas: 9, clientesActivos: 3 });
    expect(query.mock.calls[0][0]).toContain("u.rol = 'CLIENTE'");
  });

  it('distingue un error de consulta de un resultado vacío', async () => {
    query.mockRejectedValueOnce(new Error('database offline'));

    await expect(service.reservas(rango)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('describe la dispersión actual de precios como indicador y no como probabilidad', async () => {
    query.mockResolvedValueOnce([{ promedio: '100', minimo: '80', maximo: '120' }]);

    const resultado = await service.cambioPrecio();

    expect(resultado.indiceVariacionPrecios).toBe(0.4);
    expect(resultado.interpretacion).toContain('no representa una probabilidad');
  });
});
