import { validate } from 'class-validator';
import { CreateUserDto } from './create-user.dto';

function fechaAniosAtras(anios: number): string {
  const fecha = new Date();
  fecha.setUTCFullYear(fecha.getUTCFullYear() - anios);
  return fecha.toISOString().slice(0, 10);
}

function dtoValido(): CreateUserDto {
  return Object.assign(new CreateUserDto(), {
    nombres: 'María José',
    apellido_paterno: "D'Ávila",
    apellido_materno: 'Pérez-López',
    fecha_nacimiento: fechaAniosAtras(25),
    correo: 'maria@example.com',
    celular: '71234567',
    password: 'Clave123',
  });
}

describe('CreateUserDto', () => {
  it('acepta datos con tildes y los mínimos válidos del contrato', async () => {
    await expect(validate(dtoValido())).resolves.toHaveLength(0);
  });

  it('rechaza contraseña corta, correo inválido y celular fuera de rango', async () => {
    const dto = Object.assign(dtoValido(), {
      password: '1234567',
      correo: 'no-es-un-correo',
      celular: '1234567',
    });

    const propiedades = (await validate(dto)).map((error) => error.property);
    expect(propiedades).toEqual(expect.arrayContaining(['password', 'correo', 'celular']));
  });

  it('rechaza fechas imposibles y personas menores de 18 años', async () => {
    const menor = Object.assign(dtoValido(), { fecha_nacimiento: fechaAniosAtras(17) });
    const fechaImposible = Object.assign(dtoValido(), { fecha_nacimiento: '2001-02-30' });

    expect((await validate(menor)).map((error) => error.property)).toContain('fecha_nacimiento');
    expect((await validate(fechaImposible)).map((error) => error.property)).toContain('fecha_nacimiento');
  });

  it('rechaza nombres que superan 100 caracteres y roles no reconocidos', async () => {
    const dto = Object.assign(dtoValido(), {
      nombres: 'A'.repeat(101),
      rol: 'SUPERADMIN',
    });

    const propiedades = (await validate(dto)).map((error) => error.property);
    expect(propiedades).toEqual(expect.arrayContaining(['nombres', 'rol']));
  });
});
