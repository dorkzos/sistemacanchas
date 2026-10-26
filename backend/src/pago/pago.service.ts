import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import {
  Brackets,
  DataSource,
  EntityManager,
  In,
  IsNull,
  LessThan,
  Not,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';
import { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { crearConstanciaDesdeReserva } from '../reserva/constancia.util';
import { Reserva } from '../reserva/entities/reserva.entity';
import {
  ESTADOS_RESERVA_PENDIENTE_PAGO,
  EstadoReserva,
  esStaff,
  normalizarEstadoReserva,
} from '../reserva/reserva.constants';
import { serializarPago } from '../reserva/reserva.serializer';
import { redondear2 } from '../reserva/reserva.utils';
import { User } from '../users/entities/user.entity';
import { NotificacionService } from '../notificacion/notificacion.service';
import {
  validarFirmaComprobante,
  type ArchivoComprobante,
} from './comprobante-upload.util';
import { ComprobanteStorageService } from './comprobante-storage.service';
import { Comprobante } from './entities/comprobante.entity';
import { Pago } from './entities/pago.entity';
import { PagoAuditoria } from './entities/pago-auditoria.entity';
import { CreatePagoDto } from './dto/create-pago.dto';
import { HistoryQueryDto } from './dto/history-query.dto';
import { VerificarPagoDto } from './dto/verificar-pago.dto';
import {
  PagoEstado,
  PagoMetodo,
} from './pago.enums';
import { PAYMENT_GATEWAY } from './gateways/payment-gateway.interface';
import type { PaymentGateway } from './gateways/payment-gateway.interface';

type Solicitante = { id: string; rol: string };

const RELACIONES_PAGO = {
  reserva: {
    usuario: true,
    detalles: { cancha: true },
    constancia: true,
  },
  verificadoPor: true,
  comprobante: true,
} as const;

const RELACIONES_PAGO_SIN_COMPROBANTE = {
  reserva: {
    usuario: true,
    detalles: { cancha: true },
    constancia: true,
  },
  verificadoPor: true,
} as const;

@Injectable()
export class PagoService {
  private readonly logger = new Logger(PagoService.name);

  constructor(
    @InjectRepository(Pago) private readonly pagoRepository: Repository<Pago>,
    @InjectRepository(PagoAuditoria)
    private readonly auditoriaRepository: Repository<PagoAuditoria>,
    @InjectRepository(Reserva)
    private readonly reservaRepository: Repository<Reserva>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(PAYMENT_GATEWAY) private readonly paymentGateway: PaymentGateway,
    private readonly notificaciones: NotificacionService,
    private readonly comprobanteStorage: ComprobanteStorageService,
  ) {}

  getMethods(): PagoMetodo[] {
    return Object.values(PagoMetodo);
  }

  // ---------------------------------------------------------------------------
  // Flujo anterior de pasarela simulada
  // ---------------------------------------------------------------------------

  async getPendingReservations(usuarioId: string) {
    await this.cancelExpiredReservations(usuarioId);
    return this.reservaRepository.find({
      where: {
        usuario: { id: usuarioId },
        estado: In(ESTADOS_RESERVA_PENDIENTE_PAGO),
      },
      relations: RELACIONES_PAGO.reserva,
      order: { fecha: 'ASC', id_reserva: 'ASC' },
    });
  }

  async getReservationDetail(id: number, usuarioId?: string) {
    if (usuarioId) await this.cancelExpiredReservations(usuarioId);
    const reserva = await this.reservaRepository.findOne({
      where: usuarioId
        ? { id_reserva: id, usuario: { id: usuarioId } }
        : { id_reserva: id },
      relations: {
        usuario: true,
        detalles: { cancha: true },
        pagos: { verificadoPor: true },
        constancia: true,
      },
    });
    if (!reserva) throw new NotFoundException('Reserva no encontrada.');
    return reserva;
  }

  async create(
    dto: CreatePagoDto,
    usuarioId?: string,
    idempotencyKey?: string,
    ip?: string,
  ) {
    if (dto.simulateResult && process.env.NODE_ENV === 'production') {
      throw new BadRequestException(
        'La simulación del resultado solo está disponible en desarrollo.',
      );
    }

    if (!usuarioId) {
      throw new ForbiddenException('No se pudo identificar al usuario.');
    }
    const clave = idempotencyKey?.trim();
    if (clave && !/^[A-Za-z0-9_-]{16,100}$/.test(clave)) {
      throw new BadRequestException('La clave de idempotencia no es válida.');
    }
    if (clave) {
      const existente = await this.pagoRepository.findOne({
        where: { idempotencyKey: clave },
        relations: RELACIONES_PAGO,
      });
      if (existente) {
        if (existente.reserva?.id_reserva !== dto.id_reserva) {
          throw new ConflictException(
            'La clave de idempotencia ya fue usada en otra reserva.',
          );
        }
        return existente;
      }
    }

    const reserva = await this.getReservationDetail(
      dto.id_reserva,
      usuarioId,
    );
    if (
      reserva.fecha_limite_pago &&
      reserva.fecha_limite_pago.getTime() < Date.now()
    ) {
      await this.cancelarPorVencimiento(reserva.id_reserva);
      throw new BadRequestException('La reserva venció y fue cancelada.');
    }
    if (
      !ESTADOS_RESERVA_PENDIENTE_PAGO.includes(
        normalizarEstadoReserva(reserva.estado),
      )
    ) {
      throw new ConflictException(
        'Solo una reserva pendiente de pago puede iniciar un pago.',
      );
    }

    const pagoAprobado = await this.pagoRepository.exists({
      where: {
        reserva: { id_reserva: reserva.id_reserva },
        estado: PagoEstado.APROBADO,
      },
    });
    if (pagoAprobado) {
      throw new ConflictException('La reserva ya fue pagada.');
    }
    const pagoEnCurso = await this.pagoRepository.exists({
      where: {
        reserva: { id_reserva: reserva.id_reserva },
        estado: PagoEstado.PENDIENTE,
      },
    });
    if (pagoEnCurso) {
      throw new ConflictException(
        'Ya existe un pago pendiente para esta reserva.',
      );
    }

    const monto = this.montoReserva(reserva);
    if (monto <= 0) {
      throw new BadRequestException(
        'La reserva no tiene un monto válido para pagar.',
      );
    }

    const pagoPendiente = await this.pagoRepository.save(
      this.pagoRepository.create({
        reserva,
        monto,
        metodo: dto.metodo,
        referenciaPago: null,
        comprobanteArchivo: null,
        observacion: null,
        motivoRevision: null,
        idempotencyKey: clave || null,
        estado: PagoEstado.PENDIENTE,
      }),
    );
    await this.registrarAuditoria(
      pagoPendiente,
      usuarioId,
      null,
      PagoEstado.PENDIENTE,
      'Intento de pago creado.',
      ip,
    );

    let resultado: Awaited<ReturnType<PaymentGateway['processPayment']>>;
    try {
      resultado = await this.paymentGateway.processPayment({
        paymentId: pagoPendiente.id_pago,
        reservationId: reserva.id_reserva,
        amount: monto,
        method: dto.metodo,
        simulateResult: dto.simulateResult,
      });
    } catch {
      pagoPendiente.estado = PagoEstado.ERROR;
      pagoPendiente.referenciaPago = `SIM-ERROR-${pagoPendiente.id_pago}`;
      pagoPendiente.observacion =
        'No se pudo confirmar el pago con la pasarela.';
      const pagoConError = await this.pagoRepository.save(pagoPendiente);
      await this.notificarResultado(
        reserva.usuario?.id ?? usuarioId ?? '',
        pagoPendiente.id_pago,
        PagoEstado.ERROR,
      );
      return pagoConError;
    }

    if (resultado.status === PagoEstado.APROBADO) {
      try {
        const pagoAprobado = await this.aprobarPago(
          pagoPendiente.id_pago,
          resultado.reference,
          { origen: 'MOCK' },
        );
        await this.notificarResultado(
          reserva.usuario?.id ?? usuarioId ?? '',
          pagoPendiente.id_pago,
          PagoEstado.APROBADO,
        );
        return pagoAprobado;
      } catch (error) {
        try {
          const actual = await this.pagoRepository.findOne({
            where: { id_pago: pagoPendiente.id_pago },
          });
          if (actual?.estado === PagoEstado.PENDIENTE) {
            actual.estado = PagoEstado.ERROR;
            actual.referenciaPago =
              actual.referenciaPago ??
              `SIM-ERROR-${pagoPendiente.id_pago}`;
            actual.observacion =
              'No se pudo confirmar el pago con la pasarela.';
            await this.pagoRepository.save(actual);
          }
        } catch (marcadoError) {
          this.logger.warn(
            `No se pudo marcar como ERROR el pago ${pagoPendiente.id_pago}: ${
              marcadoError instanceof Error
                ? marcadoError.message
                : 'error desconocido'
            }`,
          );
        }
        await this.notificarResultado(
          reserva.usuario?.id ?? usuarioId ?? '',
          pagoPendiente.id_pago,
          PagoEstado.ERROR,
        );
        throw error;
      }
    }

    pagoPendiente.estado = resultado.status;
    pagoPendiente.referenciaPago = resultado.reference;
    if (resultado.status === PagoEstado.RECHAZADO) {
      pagoPendiente.observacion =
        'El pago fue rechazado por la pasarela simulada.';
    }
    const pagoFinal = await this.pagoRepository.save(pagoPendiente);
    await this.notificarResultado(
      reserva.usuario?.id ?? usuarioId ?? '',
      pagoPendiente.id_pago,
      resultado.status,
    );
    return pagoFinal;
  }

  // ---------------------------------------------------------------------------
  // Comprobante subido por el cliente
  // ---------------------------------------------------------------------------

  async subirComprobante(
    idReserva: number,
    usuario: Solicitante,
    archivo: ArchivoComprobante,
    referencia?: string,
  ) {
    if (!archivo) {
      throw new BadRequestException(
        'Debe adjuntar el comprobante de pago.',
      );
    }

    let confirmado = false;
    let vencioEnTransaccion = false;
    let archivoGuardado: string | null = null;
    try {
      validarFirmaComprobante(archivo);

      const reserva = await this.reservaRepository.findOne({
        where: { id_reserva: idReserva },
        relations: {
          usuario: true,
          detalles: { cancha: true },
          pagos: { verificadoPor: true },
          constancia: true,
        },
      });
      if (!reserva) {
        throw new NotFoundException('La reserva no existe.');
      }
      if (reserva.usuario?.id !== usuario.id) {
        throw new ForbiddenException(
          'Solo el propietario de la reserva puede subir su comprobante.',
        );
      }
      this.validarEstadoParaComprobante(reserva.estado);
      if (
        reserva.estado === EstadoReserva.PENDIENTE_PAGO &&
        reserva.fecha_limite_pago &&
        reserva.fecha_limite_pago.getTime() < Date.now()
      ) {
        await this.cancelarPorVencimiento(reserva.id_reserva);
        throw new BadRequestException(
          'El plazo para pagar la reserva venció y fue cancelada.',
        );
      }

      archivoGuardado = await this.comprobanteStorage.guardar(
        idReserva,
        archivo,
      );

      const pago = await this.dataSource.transaction(async (manager) => {
        const bloqueada = await manager.findOne(Reserva, {
          where: { id_reserva: idReserva },
          lock: { mode: 'pessimistic_write' },
        });
        if (!bloqueada) {
          throw new NotFoundException('La reserva no existe.');
        }
        const completa = await manager.findOne(Reserva, {
          where: { id_reserva: idReserva },
          relations: {
            usuario: true,
            detalles: { cancha: true },
            pagos: { verificadoPor: true },
            constancia: true,
          },
        });
        if (!completa) {
          throw new NotFoundException('La reserva no existe.');
        }
        if (completa.usuario?.id !== usuario.id) {
          throw new ForbiddenException(
            'Solo el propietario de la reserva puede subir su comprobante.',
          );
        }
        this.validarEstadoParaComprobante(completa.estado);
        if (
          completa.estado === EstadoReserva.PENDIENTE_PAGO &&
          completa.fecha_limite_pago &&
          completa.fecha_limite_pago.getTime() < Date.now()
        ) {
          vencioEnTransaccion = true;
          throw new BadRequestException(
            'El plazo para pagar la reserva venció y fue cancelada.',
          );
        }

        const pendiente = await manager.findOne(Pago, {
          where: {
            reserva: { id_reserva: idReserva },
            estado: PagoEstado.PENDIENTE,
          },
          select: { id_pago: true },
        });
        if (pendiente) {
          throw new ConflictException(
            'El comprobante ya se encuentra en revisión.',
          );
        }

        const monto = this.montoReserva(completa);
        if (monto <= 0) {
          throw new BadRequestException(
            'La reserva no tiene un monto válido para pagar.',
          );
        }

        const creado = await manager.save(
          manager.create(Pago, {
            reserva: completa,
            monto,
            metodo: PagoMetodo.TRANSFERENCIA,
            referenciaPago: referencia?.trim() || null,
            comprobanteArchivo: archivoGuardado,
            observacion: null,
            estado: PagoEstado.PENDIENTE,
          }),
        );
        completa.estado = EstadoReserva.PENDIENTE;
        completa.fecha_limite_pago = null;
        // No guardar el grafo completo de la reserva: `pagos` fue cargado antes
        // de crear el nuevo registro y TypeORM puede interpretar que el pago
        // recién insertado fue removido de la relación, intentando dejar
        // id_reserva en NULL. Actualizamos solo las columnas modificadas.
        await manager.update(
          Reserva,
          { id_reserva: completa.id_reserva },
          {
            estado: EstadoReserva.PENDIENTE,
            fecha_limite_pago: null,
          },
        );

        return this.cargarPagoCompleto(creado.id_pago, manager);
      });

      confirmado = true;
      await this.notificar(
        usuario.id,
        'PAGO_EN_REVISION',
        `Tu comprobante para la reserva ${reserva.codigo} fue recibido y está pendiente de verificación.`,
      );
      return serializarPago(pago);
    } catch (error) {
      if (vencioEnTransaccion) {
        try {
          await this.cancelarPorVencimiento(idReserva);
        } catch (cancelacionError) {
          this.logger.warn(
            `No se pudo cancelar la reserva vencida ${idReserva} (${cancelacionError instanceof Error ? cancelacionError.name : 'error'}).`,
          );
        }
      }
      throw error;
    } finally {
      if (!confirmado && archivoGuardado) {
        await this.comprobanteStorage.borrar(archivoGuardado);
      }
    }
  }

  async getPendientesVerificacion() {
    const pagos = await this.pagoRepository.find({
      where: {
        estado: PagoEstado.PENDIENTE,
        comprobanteArchivo: Not(IsNull()),
      },
      relations: RELACIONES_PAGO_SIN_COMPROBANTE,
      order: { fechaPago: 'ASC', id_pago: 'ASC' },
    });
    return pagos.map(serializarPago);
  }

  async verificarPago(
    idPago: number,
    dto: VerificarPagoDto,
    revisor: Solicitante,
  ) {
    const base = await this.pagoRepository.findOne({
      where: { id_pago: idPago },
      relations: RELACIONES_PAGO_SIN_COMPROBANTE,
    });
    if (!base) throw new NotFoundException('El pago no existe.');
    if (!base.reserva) {
      throw new BadRequestException(
        'El pago no tiene una reserva asociada.',
      );
    }
    if (!base.comprobanteArchivo) {
      throw new NotFoundException(
        'Este pago no tiene un comprobante subido por el cliente.',
      );
    }
    if (!(await this.comprobanteStorage.existe(base.comprobanteArchivo))) {
      throw new NotFoundException(
        'El archivo del comprobante ya no está disponible.',
      );
    }
    if (base.estado !== PagoEstado.PENDIENTE) {
      throw new ConflictException(
        'Este pago ya fue verificado.',
      );
    }

    if (!dto.aprobado) {
      const pago = await this.rechazarPago(
        idPago,
        dto.observacion,
        revisor,
      );
      await this.notificar(
        base.reserva.usuario?.id ?? '',
        'PAGO_RECHAZADO',
        `Tu comprobante para la reserva ${base.reserva.codigo} fue rechazado. Puedes subir uno nuevo.${dto.observacion ? ` Observación: ${dto.observacion}` : ''}`,
      );
      return serializarPago(pago);
    }

    const pago = await this.aprobarPago(idPago, null, {
      origen: 'VERIFICACION',
      revisor,
      observacion: dto.observacion,
    });
    await this.notificar(
      base.reserva.usuario?.id ?? '',
      'PAGO_APROBADO',
      `Tu pago para la reserva ${base.reserva.codigo} fue aprobado. Ya puedes descargar el detalle de tu reserva.`,
    );
    return serializarPago(pago);
  }

  private async rechazarPago(
    idPago: number,
    observacion: string | undefined,
    revisor: Solicitante,
  ): Promise<Pago> {
    const reservaId = await this.obtenerReservaIdDePago(idPago);
    return this.dataSource.transaction(async (manager) => {
      const reserva = await this.bloquearReserva(manager, reservaId);
      const pago = await manager.findOne(Pago, {
        where: { id_pago: idPago },
        lock: { mode: 'pessimistic_write' },
      });
      if (!pago) throw new NotFoundException('El pago no existe.');
      if (pago.estado !== PagoEstado.PENDIENTE) {
        throw new ConflictException(
          'Este pago ya fue verificado.',
        );
      }
      if (normalizarEstadoReserva(reserva.estado) !== EstadoReserva.PENDIENTE) {
        throw new ConflictException(
          'La reserva no se encuentra pendiente de verificación.',
        );
      }
      pago.estado = PagoEstado.RECHAZADO;
      pago.observacion =
        observacion?.trim() || 'Comprobante rechazado por el empleado.';
      pago.verificadoPor = { id: revisor.id } as User;
      pago.verificadoEn = new Date();
      await manager.save(pago);

      reserva.estado = EstadoReserva.RECHAZADO;
      reserva.fecha_limite_pago = null;
      await manager.save(reserva);

      return this.cargarPagoCompleto(idPago, manager);
    });
  }

  // ---------------------------------------------------------------------------
  // Archivo del comprobante
  // ---------------------------------------------------------------------------

  async obtenerArchivoComprobante(idPago: number, usuario: Solicitante) {
    const pago = await this.pagoRepository.findOne({
      where: { id_pago: idPago },
      relations: { reserva: { usuario: true } },
    });
    if (!pago) throw new NotFoundException('El pago no existe.');
    if (
      !esStaff(usuario.rol) &&
      pago.reserva?.usuario?.id !== usuario.id
    ) {
      throw new ForbiddenException(
        'No tiene acceso a este comprobante.',
      );
    }
    if (!pago.comprobanteArchivo) {
      throw new NotFoundException(
        'Este pago no tiene un comprobante subido.',
      );
    }
    const archivo = await this.comprobanteStorage.leer(
      pago.comprobanteArchivo,
    );
    if (!archivo) {
      throw new NotFoundException(
        'El archivo del comprobante ya no está disponible.',
      );
    }
    return archivo;
  }

  // ---------------------------------------------------------------------------
  // Aprobación compartida (pasarela y verificación manual)
  // ---------------------------------------------------------------------------

  private async aprobarPago(
    idPago: number,
    referencia: string | null,
    opciones: {
      origen: 'MOCK' | 'VERIFICACION';
      revisor?: Solicitante;
      observacion?: string;
    },
  ): Promise<Pago> {
    const reservaId = await this.obtenerReservaIdDePago(idPago);

    const resultado = await this.dataSource.transaction(async (manager) => {
      const reserva = await this.bloquearReserva(manager, reservaId);
      const pago = await manager.findOne(Pago, {
        where: { id_pago: idPago },
        lock: { mode: 'pessimistic_write' },
      });
      if (!pago) {
        throw new NotFoundException('El pago no existe.');
      }
      if (pago.estado !== PagoEstado.PENDIENTE) {
        throw new ConflictException(
          'Este pago ya fue verificado.',
        );
      }

      if (opciones.origen === 'VERIFICACION') {
        if (!pago.comprobanteArchivo) {
          throw new NotFoundException(
            'El pago no tiene un comprobante subido por el cliente.',
          );
        }
        if (normalizarEstadoReserva(reserva.estado) !== EstadoReserva.PENDIENTE) {
          throw new ConflictException(
            'La reserva no se encuentra pendiente de verificación.',
          );
        }
      } else {
        if (
          !ESTADOS_RESERVA_PENDIENTE_PAGO.includes(
            normalizarEstadoReserva(reserva.estado),
          )
        ) {
          throw new ConflictException(
            'La reserva ya no está pendiente de pago.',
          );
        }
        if (
          reserva.fecha_limite_pago &&
          reserva.fecha_limite_pago.getTime() < Date.now()
        ) {
          reserva.estado = EstadoReserva.CANCELADO;
          await manager.save(reserva);
          pago.estado = PagoEstado.ERROR;
          pago.referenciaPago = referencia;
          pago.observacion =
            'La reserva venció antes de confirmarse el pago.';
          await manager.save(pago);
          return {
            confirmado: false as const,
            mensaje:
              'La reserva venció antes de confirmarse el pago; el resultado requiere revisión.',
          };
        }
      }

      const completo = await manager.findOne(Reserva, {
        where: { id_reserva: reservaId },
        relations: {
          usuario: true,
          detalles: { cancha: true },
          constancia: true,
        },
      });
      if (!completo) {
        throw new NotFoundException('La reserva del pago no existe.');
      }

      const aprobadoExistente = await manager.findOne(Pago, {
        where: {
          reserva: { id_reserva: reservaId },
          estado: PagoEstado.APROBADO,
        },
        select: { id_pago: true },
      });
      if (aprobadoExistente && aprobadoExistente.id_pago !== pago.id_pago) {
        pago.estado = PagoEstado.ERROR;
        pago.referenciaPago = referencia;
        pago.observacion =
          'La reserva ya tiene otro pago aprobado; requiere revisión.';
        await manager.save(pago);
        return {
          confirmado: false as const,
          mensaje:
            'La reserva ya tiene otro pago aprobado; el resultado requiere revisión.',
        };
      }

      pago.estado = PagoEstado.APROBADO;
      pago.referenciaPago =
        referencia ?? pago.referenciaPago ?? `PAGO-${pago.id_pago}`;
      pago.fechaPago = new Date();
      pago.observacion = opciones.observacion?.trim() || null;
      pago.verificadoPor = opciones.revisor
        ? ({ id: opciones.revisor.id } as User)
        : null;
      pago.verificadoEn = new Date();
      await manager.save(pago);

      completo.estado = EstadoReserva.ACEPTADO;
      completo.fecha_limite_pago = null;
      await manager.save(completo);

      await crearConstanciaDesdeReserva(manager, completo);

      const comprobanteExistente = await manager.findOne(Comprobante, {
        where: { pago: { id_pago: pago.id_pago } },
      });
      if (!comprobanteExistente) {
        await manager.save(
          manager.create(Comprobante, {
            pago,
            codigoUnico: this.codigoComprobante(pago.id_pago),
            archivoPdfUrl: null,
          }),
        );
      }

      const otrosPendientes = await manager.find(Pago, {
        where: {
          reserva: { id_reserva: reservaId },
          estado: PagoEstado.PENDIENTE,
        },
      });
      for (const otro of otrosPendientes) {
        if (otro.id_pago === idPago) continue;
        otro.estado = PagoEstado.RECHAZADO;
        otro.observacion = 'Cerrado al aprobarse otro comprobante.';
        otro.updatedAt = new Date();
        if (opciones.revisor) {
          otro.verificadoPor = { id: opciones.revisor.id } as User;
          otro.verificadoEn = new Date();
        }
        await manager.save(otro);
      }

      return {
        confirmado: true as const,
        pago: await this.cargarPagoCompleto(idPago, manager),
      };
    });

    if (!resultado.confirmado) {
      throw new BadRequestException(resultado.mensaje);
    }
    return resultado.pago;
  }

  // ---------------------------------------------------------------------------
  // Vencimiento y consultas existentes
  // ---------------------------------------------------------------------------

  async cancelExpiredReservations(usuarioId?: string): Promise<void> {
    const pendientes = await this.reservaRepository.find({
      where: usuarioId
        ? {
            usuario: { id: usuarioId },
            estado: EstadoReserva.PENDIENTE_PAGO,
            fecha_limite_pago: LessThan(new Date()),
          }
        : {
            estado: EstadoReserva.PENDIENTE_PAGO,
            fecha_limite_pago: LessThan(new Date()),
          },
      relations: { usuario: true },
    });

    for (const candidata of pendientes) {
      const cancelada = await this.dataSource.transaction(async (manager) => {
        const reserva = await manager.findOne(Reserva, {
          where: { id_reserva: candidata.id_reserva },
          lock: { mode: 'pessimistic_write' },
        });
        if (
          !reserva ||
          normalizarEstadoReserva(reserva.estado) !==
            EstadoReserva.PENDIENTE_PAGO
        ) {
          return false;
        }
        if (
          !reserva.fecha_limite_pago ||
          reserva.fecha_limite_pago.getTime() >= Date.now()
        ) {
          return false;
        }
        const aprobado = await manager.findOne(Pago, {
          where: {
            reserva: { id_reserva: reserva.id_reserva },
            estado: PagoEstado.APROBADO,
          },
          select: { id_pago: true },
        });
        if (aprobado) return false;

        reserva.estado = EstadoReserva.CANCELADO;
        reserva.fecha_limite_pago = null;
        await manager.save(reserva);
        await manager
          .createQueryBuilder()
          .update(Pago)
          .set({
            estado: PagoEstado.RECHAZADO,
            observacion: 'Reserva vencida antes del pago.',
            updatedAt: new Date(),
          })
          .where('id_reserva = :id AND estado = :estado', {
            id: reserva.id_reserva,
            estado: PagoEstado.PENDIENTE,
          })
          .execute();
        return true;
      });

      if (cancelada) {
        try {
          await this.notificaciones.create(
            candidata.usuario?.id ?? usuarioId ?? '',
            'RESERVA_VENCIDA',
            `La reserva ${candidata.codigo} venció antes del pago y fue cancelada.`,
          );
        } catch (error) {
          this.logger.warn(
            `No se pudo registrar la notificación de vencimiento de reserva ${candidata.id_reserva} (${error instanceof Error ? error.name : 'error'}).`,
          );
        }
      }
    }
  }

  private async cancelarPorVencimiento(idReserva: number): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const reserva = await manager.findOne(Reserva, {
        where: { id_reserva: idReserva },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        !reserva ||
        normalizarEstadoReserva(reserva.estado) !==
          EstadoReserva.PENDIENTE_PAGO
      ) {
        return;
      }
      reserva.estado = EstadoReserva.CANCELADO;
      reserva.fecha_limite_pago = null;
      await manager.save(reserva);
      await manager
        .createQueryBuilder()
        .update(Pago)
        .set({
          estado: PagoEstado.RECHAZADO,
          observacion: 'Reserva vencida antes del pago.',
          updatedAt: new Date(),
        })
        .where('id_reserva = :id AND estado = :estado', {
          id: idReserva,
          estado: PagoEstado.PENDIENTE,
        })
        .execute();
    });
  }

  async getBalance(usuarioId: string) {
    if (!usuarioId) {
      throw new ForbiddenException('No se pudo identificar al usuario.');
    }
    const reservas = await this.getPendingReservations(usuarioId);
    return {
      pendingBalance: redondear2(
        reservas.reduce(
          (suma, reserva) => suma + this.montoReserva(reserva),
          0,
        ),
      ),
      pendingReservations: reservas.length,
    };
  }

  async getHistory(usuarioId: string | undefined, query: HistoryQueryDto) {
    const pagina =
      Number.isInteger(query?.pagina) && (query.pagina as number) > 0
        ? query.pagina
        : 1;
    const limite =
      Number.isInteger(query?.limite) && (query.limite as number) > 0
        ? Math.min(query.limite, 50)
        : 10;
    const consulta = this.pagoRepository
      .createQueryBuilder('pago')
      .leftJoinAndSelect('pago.reserva', 'reserva')
      .leftJoinAndSelect('reserva.usuario', 'usuario')
      .leftJoinAndSelect('reserva.detalles', 'detalle')
      .leftJoinAndSelect('detalle.cancha', 'cancha')
      .leftJoinAndSelect('pago.comprobante', 'comprobante')
      .leftJoinAndSelect('pago.verificadoPor', 'verificador');

    this.aplicarFiltros(consulta, query, usuarioId);

    const columnaOrden = {
      fecha: 'pago.fechaPago',
      monto: 'pago.monto',
      estado: 'pago.estado',
    }[query.ordenarPor ?? 'fecha'];

    const [items, total] = await consulta
      .orderBy(columnaOrden, query.direccion ?? 'DESC')
      .skip((pagina - 1) * limite)
      .take(limite)
      .getManyAndCount();

    return {
      items,
      total,
      pagina,
      limite,
      totalPaginas: Math.ceil(total / limite),
    };
  }

  async getAdminIndicators(query: HistoryQueryDto) {
    const consulta = this.pagoRepository
      .createQueryBuilder('pago')
      .leftJoin('pago.reserva', 'reserva')
      .leftJoin('reserva.usuario', 'usuario')
      .leftJoin('pago.comprobante', 'comprobante')
      .select('pago.estado', 'estado')
      .addSelect('COUNT(pago.id_pago)', 'cantidad')
      .addSelect('COALESCE(SUM(pago.monto), 0)', 'monto');
    this.aplicarFiltros(consulta, query);
    const grupos = await consulta.groupBy('pago.estado').getRawMany<{
      estado: string;
      cantidad: string;
      monto: string;
    }>();
    return grupos.map((grupo) => ({
      estado: grupo.estado,
      cantidad: Number(grupo.cantidad),
      monto: Number(Number(grupo.monto).toFixed(2)),
    }));
  }

  async getReconciliation() {
    const pagosSinConfirmacion = await this.pagoRepository
      .createQueryBuilder('pago')
      .innerJoin('pago.reserva', 'reserva')
      .where('pago.estado = :aprobado', { aprobado: PagoEstado.APROBADO })
      .andWhere('reserva.estado NOT IN (:...confirmados)', {
        confirmados: [EstadoReserva.ACEPTADO, 'CONFIRMADA'],
      })
      .select([
        'pago.id_pago AS id_pago',
        'reserva.id_reserva AS id_reserva',
        'reserva.estado AS estado_reserva',
      ])
      .getRawMany();
    const reservasSinPago = await this.reservaRepository
      .createQueryBuilder('reserva')
      .leftJoin(
        'reserva.pagos',
        'pago',
        'pago.estado = :aprobado',
        { aprobado: PagoEstado.APROBADO },
      )
      .where('reserva.estado IN (:...confirmados)', {
        confirmados: [EstadoReserva.ACEPTADO, 'CONFIRMADA'],
      })
      .andWhere('pago.id_pago IS NULL')
      .select(['reserva.id_reserva AS id_reserva'])
      .getRawMany();
    const pendientesSinResolver = await this.pagoRepository
      .createQueryBuilder('pago')
      .where('pago.estado = :pendiente', { pendiente: PagoEstado.PENDIENTE })
      .andWhere("pago.fechaPago < NOW() - INTERVAL '5 minutes'")
      .select(['pago.id_pago AS id_pago', 'pago.fechaPago AS fecha_pago'])
      .getRawMany();
    return {
      consistente:
        pagosSinConfirmacion.length === 0 &&
        reservasSinPago.length === 0 &&
        pendientesSinResolver.length === 0,
      pagosAprobadosSinReservaConfirmada: pagosSinConfirmacion,
      reservasConfirmadasSinPagoAprobado: reservasSinPago,
      pagosPendientesSinResolver: pendientesSinResolver,
    };
  }

  async getAudit(idPago: number) {
    await this.findOne(idPago);
    return this.auditoriaRepository.find({
      where: { pago: { id_pago: idPago } },
      order: { fecha: 'ASC' },
    });
  }

  private aplicarFiltros(
    consulta: SelectQueryBuilder<Pago>,
    query: HistoryQueryDto,
    usuarioId?: string,
  ): void {
    if (query.desde && query.hasta && query.desde > query.hasta) {
      throw new BadRequestException(
        'La fecha inicial no puede ser posterior a la fecha final.',
      );
    }
    if (query.desde) {
      consulta.andWhere('pago.fechaPago >= :desde', {
        desde: new Date(`${query.desde}T00:00:00-04:00`),
      });
    }
    if (query.hasta) {
      consulta.andWhere('pago.fechaPago <= :hasta', {
        hasta: new Date(`${query.hasta}T23:59:59.999-04:00`),
      });
    }
    if (query.estado) {
      consulta.andWhere('pago.estado = :estado', { estado: query.estado });
    }
    if (query.metodo) {
      consulta.andWhere('pago.metodo = :metodo', { metodo: query.metodo });
    }
    if (usuarioId) {
      consulta.andWhere('usuario.id = :usuarioId', { usuarioId });
    }
    const buscar = query.buscar?.trim();
    if (buscar) {
      consulta.andWhere(
        new Brackets((subconsulta) => {
          subconsulta
            .where('CAST(pago.id_pago AS TEXT) ILIKE :buscar', {
              buscar: `%${buscar}%`,
            })
            .orWhere('CAST(reserva.id_reserva AS TEXT) ILIKE :buscar', {
              buscar: `%${buscar}%`,
            })
            .orWhere('pago.referenciaPago ILIKE :buscar', {
              buscar: `%${buscar}%`,
            })
            .orWhere('comprobante.codigoUnico ILIKE :buscar', {
              buscar: `%${buscar}%`,
            });
        }),
      );
    }
  }

  findAll() {
    return this.pagoRepository.find({
      relations: RELACIONES_PAGO,
      order: { fechaPago: 'DESC' },
    });
  }

  findAllForUser(usuarioId: string) {
    return this.pagoRepository.find({
      where: { reserva: { usuario: { id: usuarioId } } },
      relations: RELACIONES_PAGO,
      order: { fechaPago: 'DESC' },
    });
  }

  async findOne(id: number, usuarioId?: string) {
    const pago = await this.pagoRepository.findOne({
      where: { id_pago: id },
      relations: RELACIONES_PAGO,
    });
    if (!pago) throw new NotFoundException('El pago no existe.');
    if (usuarioId && pago.reserva?.usuario?.id !== usuarioId) {
      throw new ForbiddenException(
        'No puedes consultar el pago de otro usuario.',
      );
    }
    return pago;
  }

  async getReceipt(id: number, usuarioId?: string) {
    const pago = await this.findOne(id, usuarioId);
    if (pago.estado !== PagoEstado.APROBADO || !pago.comprobante) {
      throw new NotFoundException(
        'No hay un comprobante disponible para este pago.',
      );
    }
    return pago;
  }

  serializar(pago: Pago) {
    return serializarPago(pago);
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private async cargarPagoCompleto(
    idPago: number,
    manager?: EntityManager,
  ): Promise<Pago> {
    const repositorio = manager
      ? manager.getRepository(Pago)
      : this.pagoRepository;
    const pago = await repositorio.findOne({
      where: { id_pago: idPago },
      relations: RELACIONES_PAGO,
    });
    if (!pago) throw new NotFoundException('El pago no existe.');
    return pago;
  }

  private async obtenerReservaIdDePago(idPago: number): Promise<number> {
    const pago = await this.pagoRepository.findOne({
      where: { id_pago: idPago },
      relations: { reserva: true },
    });
    if (!pago) throw new NotFoundException('El pago no existe.');
    if (!pago.reserva) {
      throw new BadRequestException(
        'El pago no tiene una reserva asociada.',
      );
    }
    return pago.reserva.id_reserva;
  }

  private async bloquearReserva(
    manager: EntityManager,
    idReserva: number,
  ): Promise<Reserva> {
    const reserva = await manager.findOne(Reserva, {
      where: { id_reserva: idReserva },
      lock: { mode: 'pessimistic_write' },
    });
    if (!reserva) {
      throw new NotFoundException('La reserva del pago no existe.');
    }
    return reserva;
  }

  private validarEstadoParaComprobante(estado: string): void {
    const normalizado = normalizarEstadoReserva(estado);
    if (normalizado === EstadoReserva.PENDIENTE) {
      throw new ConflictException(
        'El comprobante ya se encuentra en revisión.',
      );
    }
    if (
      normalizado === EstadoReserva.ACEPTADO ||
      normalizado === EstadoReserva.CANCELADO
    ) {
      throw new ConflictException(
        'La reserva no admite un nuevo comprobante en su estado actual.',
      );
    }
    if (
      normalizado !== EstadoReserva.PENDIENTE_PAGO &&
      normalizado !== EstadoReserva.RECHAZADO
    ) {
      throw new ConflictException(
        'La reserva no está pendiente de pago.',
      );
    }
  }

  private montoReserva(reserva: Reserva): number {
    const total = Number(reserva.total);
    if (Number.isFinite(total) && total > 0) return redondear2(total);
    return this.calcularMonto(reserva.detalles ?? []);
  }

  private calcularMonto(detalles: DetalleReserva[]): number {
    return redondear2(
      detalles.reduce(
        (suma, detalle) => suma + (Number(detalle?.subtotal) || 0),
        0,
      ),
    );
  }

  private codigoComprobante(idPago: number): string {
    const parte =
      `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`.toUpperCase();
    return `CMP-${idPago}-${parte}`;
  }

  private async registrarAuditoria(
    pago: Pago,
    usuarioId: string | null,
    estadoAnterior: string | null,
    estadoNuevo: string,
    motivo: string,
    ip?: string,
  ): Promise<void> {
    await this.auditoriaRepository.save(
      this.auditoriaRepository.create({
        pago,
        usuarioId,
        estadoAnterior,
        estadoNuevo,
        motivo,
        direccionIp: ip?.slice(0, 64) || null,
      }),
    );
  }

  private async notificarResultado(
    usuarioId: string,
    pagoId: number,
    estado: PagoEstado,
  ): Promise<void> {
    if (!usuarioId) return;
    const mensajes = {
      [PagoEstado.APROBADO]: `El pago ${pagoId} fue aprobado. Tu comprobante ya está disponible en el historial.`,
      [PagoEstado.RECHAZADO]: `El pago ${pagoId} fue rechazado. Puedes revisar el historial e intentarlo otra vez si la reserva sigue pendiente.`,
      [PagoEstado.ERROR]: `No se pudo confirmar el pago ${pagoId}. Revisa el historial antes de volver a intentarlo.`,
    };

    try {
      await this.notificaciones.create(
        usuarioId,
        `PAGO_${estado}`,
        mensajes[estado as keyof typeof mensajes],
      );
    } catch (error) {
      this.logger.warn(
        `No se pudo registrar la notificación del pago ${pagoId} (${error instanceof Error ? error.name : 'error'}).`,
      );
    }
  }

  private async notificar(
    usuarioId: string,
    tipo: string,
    mensaje: string,
  ): Promise<void> {
    if (!usuarioId) return;
    try {
      await this.notificaciones.create(usuarioId, tipo, mensaje);
    } catch (error) {
      this.logger.warn(
        `No se pudo registrar la notificación ${tipo} (${error instanceof Error ? error.name : 'error'}).`,
      );
    }
  }
}
