import { ROLES_KEY } from '../users/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';
import { EventoController } from './evento.controller';

describe('EventoController', () => {
  it.each(['findAll', 'resumen', 'findOne'] as const)(
    'permite al cliente consultar mediante %s',
    (metodo) => {
      const roles = Reflect.getMetadata(
        ROLES_KEY,
        EventoController.prototype[metodo],
      ) as UserRole[];

      expect(roles).toContain(UserRole.CLIENTE);
      expect(roles).toContain(UserRole.EMPLEADO);
      expect(roles).toContain(UserRole.ADMINISTRADOR);
    },
  );

  it.each(['create', 'update', 'remove'] as const)(
    'mantiene %s restringido al personal',
    (metodo) => {
      const roles = Reflect.getMetadata(
        ROLES_KEY,
        EventoController.prototype[metodo],
      ) as UserRole[] | undefined;

      // Sin metadatos propios, el método hereda la restricción del controlador.
      expect(roles).toBeUndefined();
      const rolesControlador = Reflect.getMetadata(
        ROLES_KEY,
        EventoController,
      ) as UserRole[];
      expect(rolesControlador).toEqual([
        UserRole.ADMINISTRADOR,
        UserRole.EMPLEADO,
      ]);
    },
  );
});
