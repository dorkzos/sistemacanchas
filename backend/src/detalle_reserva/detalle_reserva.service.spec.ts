import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DetalleReservaService } from './detalle_reserva.service';
import { DetalleReserva } from './entities/detalle_reserva.entity';

describe('DetalleReservaService', () => {
  let service: DetalleReservaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DetalleReservaService,
        {
          provide: getRepositoryToken(DetalleReserva),
          useValue: { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), preload: jest.fn(), remove: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<DetalleReservaService>(DetalleReservaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
