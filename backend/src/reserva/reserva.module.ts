import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Cancha } from '../cancha/cancha.entity';
import { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { DisponibilidadModule } from '../disponibilidad/disponibilidad.module';
import { NotificacionModule } from '../notificacion/notificacion.module';
import { JwtAuthGuard, RolesGuard } from '../users/jwt-auth.guard';
import { ConstanciaReserva } from './entities/constancia-reserva.entity';
import { Reserva } from './entities/reserva.entity';
import { ReservaPdfService } from './reserva-pdf.service';
import { ReservaController } from './reserva.controller';
import { ReservaService } from './reserva.service';
import { ReservasController } from './reservas.controller';

@Module({
  imports: [
    AuthModule,
    DisponibilidadModule,
    NotificacionModule,
    TypeOrmModule.forFeature([
      Reserva,
      Cancha,
      DetalleReserva,
      ConstanciaReserva,
    ]),
  ],
  controllers: [ReservaController, ReservasController],
  providers: [ReservaService, ReservaPdfService, JwtAuthGuard, RolesGuard],
  exports: [ReservaService, ReservaPdfService],
})
export class ReservaModule {}
