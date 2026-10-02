import { Test, TestingModule } from '@nestjs/testing';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { DetalleReservaController } from './detalle_reserva.controller';
import { DetalleReservaService } from './detalle_reserva.service';
import { JwtAuthGuard, RolesGuard, ROLES_KEY } from '../users/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';

describe('DetalleReservaController', () => {
  let controller: DetalleReservaController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DetalleReservaController],
      providers: [
        { provide: DetalleReservaService, useValue: {} },
        { provide: JwtAuthGuard, useValue: { canActivate: () => true } },
        { provide: RolesGuard, useValue: { canActivate: () => true } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<DetalleReservaController>(DetalleReservaController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('protege todas las rutas con JWT y validación de roles', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, DetalleReservaController) as Function[];

    expect(guards).toContain(JwtAuthGuard);
    expect(guards).toContain(RolesGuard);
  });

  it.each(['create', 'findAll', 'findOne', 'update', 'remove'] as const)(
    'reserva la ruta %s al personal y no al cliente',
    (method) => {
      const roles = Reflect.getMetadata(
        ROLES_KEY,
        DetalleReservaController.prototype[method],
      ) as UserRole[];

      expect(roles).toEqual([UserRole.ADMINISTRADOR, UserRole.EMPLEADO]);
      expect(roles).not.toContain(UserRole.CLIENTE);
    },
  );
});
