import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

import { UsersService } from './users.service';
import { User, UserEstado, UserRole } from './entities/user.entity';
import { VerificationService } from '../mail/verification.service';

describe('UsersService', () => {
  let service: UsersService;
  let repositorio: {
    findOne: jest.Mock;
    find: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    remove: jest.Mock;
    softRemove: jest.Mock;
  };
  let verificationService: { send: jest.Mock };

  const dtoBase = {
    nombres: 'Ana',
    apellido_paterno: 'Perez',
    apellido_materno: 'Lopez',
    fecha_nacimiento: '1998-05-20',
    correo: 'ana@example.com',
    celular: '999888777',
    password: 'clave1234',
  };

  beforeEach(async () => {
    repositorio = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((datos: Partial<User>) => datos),
      save: jest.fn((datos: Partial<User>) =>
        Promise.resolve({ id: 'uuid-1', ...datos }),
      ),
      remove: jest.fn(),
      softRemove: jest.fn(),
      restore: jest.fn(),
    };
    verificationService = { send: jest.fn().mockResolvedValue(true) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: repositorio },
        { provide: VerificationService, useValue: verificationService },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  it('RF02: rechaza un correo ya registrado', async () => {
    repositorio.findOne.mockResolvedValueOnce({ id: 'otro' });

    await expect(service.create(dtoBase)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('RF02: rechaza un celular ya registrado', async () => {
    repositorio.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'otro' });

    await expect(service.create(dtoBase)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('RNF01: guarda el hash bcrypt y nunca la contraseña en texto plano', async () => {
    repositorio.findOne.mockResolvedValue(null);

    const creado = await service.create(dtoBase);
    const guardado = repositorio.save.mock.calls[0][0] as User;

    expect(guardado.password_hash).not.toBe(dtoBase.password);
    expect(await bcrypt.compare(dtoBase.password, guardado.password_hash)).toBe(
      true,
    );
    expect(creado).not.toHaveProperty('password');
    expect(creado).not.toHaveProperty('password_hash');
  });

  it('RF05: el registro público siempre crea CLIENTE y en estado Activo', async () => {
    repositorio.findOne.mockResolvedValue(null);

    await service.create(
      { ...dtoBase, rol: UserRole.ADMINISTRADOR },
      UserRole.CLIENTE,
      false,
    );
    const guardado = repositorio.save.mock.calls[0][0] as User;

    expect(guardado.rol).toBe(UserRole.CLIENTE);
    expect(guardado.estado).toBe(UserEstado.ACTIVO);
  });

  it('RF04: dispara el correo de bienvenida', async () => {
    repositorio.findOne.mockResolvedValue(null);

    await service.create(dtoBase);

    expect(verificationService.send).toHaveBeenCalledWith('uuid-1');
  });

  it('RF08: el directorio solo consulta clientes', async () => {
    repositorio.find.mockResolvedValue([]);

    await service.getDirectory('ana');

    const opciones = repositorio.find.mock.calls[0][0] as {
      where: Array<Record<string, unknown>>;
    };
    expect(Array.isArray(opciones.where)).toBe(true);
    expect(
      opciones.where.every((condicion) => condicion.rol === UserRole.CLIENTE),
    ).toBe(true);
  });

  it('RF07: no permite que un administrador bloquee su propia cuenta', async () => {
    await expect(
      service.changeStatus('uuid-1', UserEstado.BLOQUEADO, 'uuid-1'),
    ).rejects.toThrow('No puedes bloquear tu propia cuenta');
  });

  it('RF07: elimina usuarios de forma lógica para conservar sus datos', async () => {
    const usuario = {
      id: 'uuid-2',
      correo: 'cliente@example.com',
      rol: UserRole.CLIENTE,
    } as User;
    repositorio.findOne.mockResolvedValue(usuario);
    repositorio.softRemove.mockResolvedValue(usuario);

    await service.remove('uuid-2', 'admin-id');

    expect(repositorio.softRemove).toHaveBeenCalledWith(usuario);
    expect(repositorio.remove).not.toHaveBeenCalled();
  });

  it('RF07: recupera un usuario eliminado restaurando su deleted_at', async () => {
    const usuarioEliminado = {
      id: 'uuid-2',
      correo: 'cliente@example.com',
      deleted_at: new Date(),
    } as User;
    repositorio.findOne.mockResolvedValue(usuarioEliminado);
    repositorio.restore.mockResolvedValue({ affected: 1 });

    await service.restore('uuid-2');

    expect(repositorio.restore).toHaveBeenCalledWith('uuid-2');
  });

  it('RF07: no recupera un usuario que no está eliminado', async () => {
    const usuarioActivo = {
      id: 'uuid-3',
      correo: 'activo@example.com',
      deleted_at: null,
    } as User;
    repositorio.findOne.mockResolvedValue(usuarioActivo);

    await expect(service.restore('uuid-3')).rejects.toThrow(
      'Usuario no encontrado o la cuenta no está eliminada',
    );
    expect(repositorio.restore).not.toHaveBeenCalled();
  });

  it('RF06: cambiar el correo invalida su verificación anterior', async () => {
    const usuario = {
      id: 'uuid-1',
      correo: 'ana@example.com',
      correo_verificado: true,
      verificacion_hash: 'hash-anterior',
      verificacion_expira: new Date('2030-01-01T00:00:00Z'),
      celular: '999888777',
      rol: UserRole.CLIENTE,
    } as User;
    repositorio.findOne
      .mockResolvedValueOnce(usuario)
      .mockResolvedValueOnce(null);

    await service.update('uuid-1', { correo: ' NUEVA@example.com ' });

    const guardado = repositorio.save.mock.calls[0][0] as User;
    expect(guardado.correo).toBe('nueva@example.com');
    expect(guardado.correo_verificado).toBe(false);
    expect(guardado.verificacion_hash).toBeNull();
    expect(guardado.verificacion_expira).toBeNull();
  });

  it('RF08: cambiar el correo del cliente también invalida su verificación', async () => {
    const cliente = {
      id: 'cliente-id',
      correo: 'cliente@example.com',
      correo_verificado: true,
      verificacion_hash: 'hash-anterior',
      verificacion_expira: new Date('2030-01-01T00:00:00Z'),
      rol: UserRole.CLIENTE,
    } as User;
    repositorio.findOne
      .mockResolvedValueOnce(cliente)
      .mockResolvedValueOnce(null);

    await service.updateClientContact('cliente-id', {
      correo: 'nuevo@example.com',
    });

    const guardado = repositorio.save.mock.calls[0][0] as User;
    expect(guardado.correo_verificado).toBe(false);
    expect(guardado.verificacion_hash).toBeNull();
    expect(guardado.verificacion_expira).toBeNull();
  });
});
