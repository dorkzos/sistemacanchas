import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { Reserva } from '../reserva/entities/reserva.entity';
import { Comprobante } from './entities/comprobante.entity';
import { Pago } from './entities/pago.entity';
import { CreatePagoDto } from './dto/create-pago.dto';
import { HistoryQueryDto } from './dto/history-query.dto';
import {
  ESTADOS_RESERVA_PENDIENTE_PAGO,
  PagoEstado,
  PagoMetodo,
} from './pago.enums';
import { PAYMENT_GATEWAY } from './gateways/payment-gateway.interface';
import type { PaymentGateway } from './gateways/payment-gateway.interface';
import { NotificacionService } from '../notificacion/notificacion.service';

@Injectable()
export class PagoService {
  private readonly logger = new Logger(PagoService.name);

  constructor(
    @InjectRepository(Pago) private readonly pagoRepository: Repository<Pago>,
    @InjectRepository(Reserva) private readonly reservaRepository: Repository<Reserva>,
    @InjectRepository(DetalleReserva) private readonly detalleRepository: Repository<DetalleReserva>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(PAYMENT_GATEWAY) private readonly paymentGateway: PaymentGateway,
    private readonly notificaciones: NotificacionService,
  ) {}

  getMethods(): PagoMetodo[] {
    return Object.values(PagoMetodo);
  }

  async getPendingReservations(usuarioId: string) {
    await this.cancelExpiredReservations(usuarioId);
    return this.reservaRepository.find({
      where: { usuario: { id: usuarioId }, estado: In(ESTADOS_RESERVA_PENDIENTE_PAGO) },
      relations: { usuario: true, detalles: { cancha: true }, pagos: true },
      order: { fecha_reserva: 'ASC' },
    });
  }

  async getReservationDetail(id: number, usuarioId?: string) {
    if (usuarioId) await this.cancelExpiredReservations(usuarioId);
    const reserva = await this.reservaRepository.findOne({
      where: usuarioId ? { id_reserva: id, usuario: { id: usuarioId } } : { id_reserva: id },
      relations: { usuario: true, detalles: { cancha: true } },
    });
    if (!reserva) throw new NotFoundException('Reserva no encontrada.');
    return reserva;
  }

  async create(dto: CreatePagoDto, usuarioId?: string) {
    if (dto.simulateResult && process.env.NODE_ENV === 'production') {
      throw new BadRequestException('La simulación del resultado solo está disponible en desarrollo.');
    }

    const reserva = await this.getReservationDetail(dto.id_reserva, usuarioId);
    if (reserva.fecha_limite_pago && reserva.fecha_limite_pago.getTime() < Date.now()) {
      await this.reservaRepository.update({ id_reserva: reserva.id_reserva }, { estado: 'CANCELADO' });
      throw new BadRequestException('La reserva venció y fue cancelada.');
    }
    if (!ESTADOS_RESERVA_PENDIENTE_PAGO.includes(reserva.estado as never)) {
      throw new BadRequestException('Solo una reserva pendiente de pago puede iniciar un pago.');
    }

    const pagoAprobado = await this.pagoRepository.exists({
      where: { reserva: { id_reserva: reserva.id_reserva }, estado: PagoEstado.APROBADO },
    });
    if (pagoAprobado) throw new BadRequestException('La reserva ya fue pagada.');

    const monto = this.calcularMonto(reserva.detalles ?? []);
    if (monto <= 0) throw new BadRequestException('La reserva no tiene un monto válido para pagar.');

    const pagoPendiente = await this.pagoRepository.save(this.pagoRepository.create({
      reserva,
      monto,
      metodo: dto.metodo,
      referenciaPago: null,
      estado: PagoEstado.PENDIENTE,
    }));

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
      const pagoConError = await this.pagoRepository.save(pagoPendiente);
      await this.notificarResultado(reserva.usuario?.id ?? usuarioId ?? '', pagoPendiente.id_pago, PagoEstado.ERROR);
      return pagoConError;
    }

    if (resultado.status === PagoEstado.APROBADO) {
      try {
        const pagoAprobado = await this.approvePayment(pagoPendiente.id_pago, resultado.reference);
        await this.notificarResultado(reserva.usuario?.id ?? usuarioId ?? '', pagoPendiente.id_pago, PagoEstado.APROBADO);
        return pagoAprobado;
      } catch (error) {
        await this.notificarResultado(reserva.usuario?.id ?? usuarioId ?? '', pagoPendiente.id_pago, PagoEstado.ERROR);
        throw error;
      }
    }

    pagoPendiente.estado = resultado.status;
    pagoPendiente.referenciaPago = resultado.reference;
    const pagoFinal = await this.pagoRepository.save(pagoPendiente);
    await this.notificarResultado(reserva.usuario?.id ?? usuarioId ?? '', pagoPendiente.id_pago, resultado.status);
    return pagoFinal;
  }

  private async notificarResultado(usuarioId: string, pagoId: number, estado: PagoEstado): Promise<void> {
    if (!usuarioId) return;
    const mensajes = {
      [PagoEstado.APROBADO]: `El pago ${pagoId} fue aprobado. Tu comprobante ya está disponible en el historial.`,
      [PagoEstado.RECHAZADO]: `El pago ${pagoId} fue rechazado. Puedes revisar el historial e intentarlo otra vez si la reserva sigue pendiente.`,
      [PagoEstado.ERROR]: `No se pudo confirmar el pago ${pagoId}. Revisa el historial antes de volver a intentarlo.`,
    };

    try {
      await this.notificaciones.create(usuarioId, `PAGO_${estado}`, mensajes[estado as keyof typeof mensajes]);
    } catch (error) {
      this.logger.warn(`No se pudo registrar la notificación del pago ${pagoId} (${error instanceof Error ? error.name : 'error'}).`);
    }
  }

  private calcularMonto(detalles: DetalleReserva[]): number {
    return Number(detalles.reduce((suma, detalle) => suma + (Number(detalle?.subtotal) || 0), 0).toFixed(2));
  }

  private async approvePayment(idPago: number, referencia: string) {
    const resultado = await this.dataSource.transaction(async (manager) => {
      const pago = await manager.findOne(Pago, {
        where: { id_pago: idPago },
        lock: { mode: 'pessimistic_write' },
      });
      if (!pago) throw new NotFoundException('El pago no existe.');

      const pagoConReserva = await manager.findOne(Pago, {
        where: { id_pago: idPago },
        relations: { reserva: true },
      });
      if (!pagoConReserva?.reserva) {
        pago.estado = PagoEstado.ERROR;
        pago.referenciaPago = referencia;
        await manager.save(pago);
        return { confirmado: false as const, mensaje: 'La reserva del pago no existe; el resultado requiere revisión.' };
      }
      const reserva = await manager.findOne(Reserva, {
        where: { id_reserva: pagoConReserva.reserva.id_reserva },
        lock: { mode: 'pessimistic_write' },
      });
      if (!reserva) {
        pago.estado = PagoEstado.ERROR;
        pago.referenciaPago = referencia;
        await manager.save(pago);
        return { confirmado: false as const, mensaje: 'La reserva no existe; el resultado del pago requiere revisión.' };
      }
      if (reserva.fecha_limite_pago && reserva.fecha_limite_pago.getTime() < Date.now()) {
        reserva.estado = 'CANCELADO';
        await manager.save(reserva);
        pago.estado = PagoEstado.ERROR;
        pago.referenciaPago = referencia;
        await manager.save(pago);
        return { confirmado: false as const, mensaje: 'La reserva venció antes de confirmarse el pago; el resultado requiere revisión.' };
      }
      if (!ESTADOS_RESERVA_PENDIENTE_PAGO.includes(reserva.estado as never)) {
        pago.estado = PagoEstado.ERROR;
        pago.referenciaPago = referencia;
        await manager.save(pago);
        return { confirmado: false as const, mensaje: 'La reserva ya no está pendiente de pago; el resultado requiere revisión.' };
      }

      const aprobadoExistente = await manager.findOne(Pago, {
        where: { reserva: { id_reserva: reserva.id_reserva }, estado: PagoEstado.APROBADO },
        select: { id_pago: true },
      });
      if (aprobadoExistente && aprobadoExistente.id_pago !== pago.id_pago) {
        pago.estado = PagoEstado.ERROR;
        pago.referenciaPago = referencia;
        await manager.save(pago);
        return { confirmado: false as const, mensaje: 'La reserva ya tiene otro pago aprobado; el resultado requiere revisión.' };
      }

      pago.estado = PagoEstado.APROBADO;
      pago.referenciaPago = referencia;
      pago.fechaPago = new Date();
      await manager.save(pago);

      reserva.estado = 'CONFIRMADA';
      await manager.save(reserva);

      const comprobante = manager.create(Comprobante, {
        pago,
        codigoUnico: this.codigoComprobante(pago.id_pago),
        archivoPdfUrl: null,
      });
      await manager.save(comprobante);

      const pagoConfirmado = await manager.findOneOrFail(Pago, {
        where: { id_pago: pago.id_pago },
        relations: { reserva: true, comprobante: true },
      });
      return { confirmado: true as const, pago: pagoConfirmado };
    });

    if (!resultado.confirmado) throw new BadRequestException(resultado.mensaje);
    return resultado.pago;
  }

  private codigoComprobante(idPago: number): string {
    const parte = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`.toUpperCase();
    return `CMP-${idPago}-${parte}`;
  }

  async cancelExpiredReservations(usuarioId?: string): Promise<void> {
    const pendientes = await this.reservaRepository.find({
      where: usuarioId
        ? { usuario: { id: usuarioId }, estado: In(ESTADOS_RESERVA_PENDIENTE_PAGO) }
        : { estado: In(ESTADOS_RESERVA_PENDIENTE_PAGO) },
      relations: { usuario: true },
    });

    for (const candidata of pendientes) {
      if (!candidata.fecha_limite_pago || candidata.fecha_limite_pago.getTime() >= Date.now()) continue;
      const cancelada = await this.dataSource.transaction(async (manager) => {
        const reserva = await manager.findOne(Reserva, {
          where: { id_reserva: candidata.id_reserva },
          lock: { mode: 'pessimistic_write' },
        });
        if (!reserva || !ESTADOS_RESERVA_PENDIENTE_PAGO.includes(reserva.estado as never)) return false;
        const aprobado = await manager.findOne(Pago, {
          where: { reserva: { id_reserva: reserva.id_reserva }, estado: PagoEstado.APROBADO },
          select: { id_pago: true },
        });
        if (aprobado) return false;
        reserva.estado = 'CANCELADO';
        await manager.save(reserva);
        return true;
      });
      if (cancelada && candidata.usuario?.id) {
        try {
          await this.notificaciones.create(
            candidata.usuario.id,
            'RESERVA_VENCIDA',
            `La reserva ${candidata.id_reserva} venció antes del pago y fue cancelada.`,
          );
        } catch (error) {
          this.logger.warn(`No se pudo registrar la notificación de vencimiento de reserva ${candidata.id_reserva} (${error instanceof Error ? error.name : 'error'}).`);
        }
      }
    }
  }

  async getBalance(usuarioId: string) {
    if (!usuarioId) throw new ForbiddenException('No se pudo identificar al usuario.');
    const reservas = await this.getPendingReservations(usuarioId);
    return {
      pendingBalance: Number(reservas.reduce((suma, reserva) => suma + this.calcularMonto(reserva.detalles ?? []), 0).toFixed(2)),
      pendingReservations: reservas.length,
    };
  }

  async getHistory(usuarioId: string | undefined, query: HistoryQueryDto) {
    const pagina = Number.isInteger(query?.pagina) && (query.pagina as number) > 0 ? query.pagina : 1;
    const limite = Number.isInteger(query?.limite) && (query.limite as number) > 0 ? Math.min(query.limite, 50) : 10;
    const consulta = this.pagoRepository
      .createQueryBuilder('pago')
      .leftJoinAndSelect('pago.reserva', 'reserva')
      .leftJoinAndSelect('reserva.usuario', 'usuario')
      .leftJoinAndSelect('reserva.detalles', 'detalle')
      .leftJoinAndSelect('detalle.cancha', 'cancha')
      .leftJoinAndSelect('pago.comprobante', 'comprobante');

    if (query.desde) {
      consulta.andWhere('pago.fechaPago >= :desde', { desde: new Date(`${query.desde}T00:00:00.000Z`) });
    }
    if (query.hasta) {
      consulta.andWhere('pago.fechaPago <= :hasta', { hasta: new Date(`${query.hasta}T23:59:59.999Z`) });
    }
    if (query.estado) consulta.andWhere('pago.estado = :estado', { estado: query.estado });
    if (usuarioId) consulta.andWhere('usuario.id = :usuarioId', { usuarioId });

    const [items, total] = await consulta
      .orderBy('pago.fechaPago', 'DESC')
      .skip((pagina - 1) * limite)
      .take(limite)
      .getManyAndCount();

    return {
      items,
      total,
      pagina,
      limite,
    };
  }

  findAll() {
    return this.pagoRepository.find({ relations: { reserva: true, comprobante: true }, order: { fechaPago: 'DESC' } });
  }

  findAllForUser(usuarioId: string) {
    return this.pagoRepository.find({
      where: { reserva: { usuario: { id: usuarioId } } },
      relations: { reserva: { usuario: true }, comprobante: true },
      order: { fechaPago: 'DESC' },
    });
  }

  async findOne(id: number, usuarioId?: string) {
    const pago = await this.pagoRepository.findOne({
      where: { id_pago: id },
      relations: { reserva: { usuario: true, detalles: { cancha: true } }, comprobante: true },
    });
    if (!pago) throw new NotFoundException('El pago no existe.');
    if (usuarioId && pago.reserva?.usuario?.id !== usuarioId) {
      throw new ForbiddenException('No puedes consultar el pago de otro usuario.');
    }
    return pago;
  }

  async getReceipt(id: number, usuarioId?: string) {
    const pago = await this.findOne(id, usuarioId);
    if (pago.estado !== PagoEstado.APROBADO || !pago.comprobante) {
      throw new NotFoundException('No hay un comprobante disponible para este pago.');
    }
    return pago;
  }
}
