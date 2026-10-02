import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DetalleReservaService } from './detalle_reserva.service';
import { DetalleReservaController } from './detalle_reserva.controller';
import { DetalleReserva } from './entities/detalle_reserva.entity';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard, RolesGuard } from '../users/jwt-auth.guard';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([DetalleReserva])],
  controllers: [DetalleReservaController],
  providers: [DetalleReservaService, JwtAuthGuard, RolesGuard],
  exports: [DetalleReservaService],
})
export class DetalleReservaModule {}
