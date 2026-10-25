import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { NotificacionModule } from '../notificacion/notificacion.module';
import { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { Reserva } from '../reserva/entities/reserva.entity';
import { Comprobante } from './entities/comprobante.entity';
import { Pago } from './entities/pago.entity';
import { PagoAuditoria } from './entities/pago-auditoria.entity';
import { PAYMENT_GATEWAY } from './gateways/payment-gateway.interface';
import { MockPaymentGateway } from './gateways/mock-payment.gateway';
import { PagoController } from './pago.controller';
import { PagoService } from './pago.service';
import { JwtAuthGuard, RolesGuard } from '../users/jwt-auth.guard';

@Module({
  imports: [AuthModule, ConfigModule, NotificacionModule, TypeOrmModule.forFeature([Pago, PagoAuditoria, Comprobante, Reserva, DetalleReserva])],
  controllers: [PagoController],
  providers: [PagoService, JwtAuthGuard, RolesGuard, MockPaymentGateway, { provide: PAYMENT_GATEWAY, useExisting: MockPaymentGateway }],
  exports: [PagoService],
})
export class PagoModule {}
