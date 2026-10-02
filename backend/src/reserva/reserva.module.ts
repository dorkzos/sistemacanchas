import { Module } from '@nestjs/common';
import { ReservaService } from './reserva.service';
import { ReservaController } from './reserva.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Reserva } from './entities/reserva.entity';
import { Cancha } from '../cancha/cancha.entity';
import { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard, RolesGuard } from '../users/jwt-auth.guard';
import { DisponibilidadModule } from '../disponibilidad/disponibilidad.module';
import { NotificacionModule } from '../notificacion/notificacion.module';
@Module({
  imports: [AuthModule, DisponibilidadModule, NotificacionModule, TypeOrmModule.forFeature([Reserva, Cancha, DetalleReserva])],
  controllers: [ReservaController],
  providers: [ReservaService, JwtAuthGuard, RolesGuard],
})
export class ReservaModule {}
