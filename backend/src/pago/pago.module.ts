import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { NotificacionModule } from '../notificacion/notificacion.module';
import { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { ConstanciaReserva } from '../reserva/entities/constancia-reserva.entity';
import { Reserva } from '../reserva/entities/reserva.entity';
import { Comprobante } from './entities/comprobante.entity';
import { Pago } from './entities/pago.entity';
import { PagoAuditoria } from './entities/pago-auditoria.entity';
import { PAYMENT_GATEWAY } from './gateways/payment-gateway.interface';
import { MockPaymentGateway } from './gateways/mock-payment.gateway';
import {
  PagoController,
  ReservaComprobanteController,
} from './pago.controller';
import { PagoService } from './pago.service';
import { LimpiarComprobanteInterceptor } from './comprobante-upload.interceptor';
import { JwtAuthGuard, RolesGuard } from '../users/jwt-auth.guard';

@Module({
  imports: [
    AuthModule,
    ConfigModule,
    NotificacionModule,
    TypeOrmModule.forFeature([
      Pago,
      PagoAuditoria,
      Comprobante,
      Reserva,
      DetalleReserva,
      ConstanciaReserva,
    ]),
  ],
  controllers: [PagoController, ReservaComprobanteController],
  providers: [
    PagoService,
    LimpiarComprobanteInterceptor,
    JwtAuthGuard,
    RolesGuard,
    MockPaymentGateway,
    { provide: PAYMENT_GATEWAY, useExisting: MockPaymentGateway },
  ],
  exports: [PagoService],
})
export class PagoModule {}
