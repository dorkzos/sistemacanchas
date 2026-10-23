import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Cancha } from '../cancha/cancha.entity';
import { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { User } from '../users/entities/user.entity';
import { JwtAuthGuard, RolesGuard } from '../users/jwt-auth.guard';
import { Evento } from './entities/evento.entity';
import { EventoController } from './evento.controller';
import { EventoService } from './evento.service';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([Evento, Cancha, User, DetalleReserva])],
  controllers: [EventoController],
  providers: [EventoService, JwtAuthGuard, RolesGuard],
  exports: [EventoService],
})
export class EventoModule {}
