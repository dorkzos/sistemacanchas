import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Disponibilidad } from './disponibilidad.entity';
import { Cancha } from '../cancha/cancha.entity';
import { Horario } from '../horario/horario.entity';
import { DisponibilidadService } from './disponibilidad.service';
import { DisponibilidadController } from './disponibilidad.controller';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([Disponibilidad, Cancha, Horario])],
  controllers: [DisponibilidadController],
  providers: [DisponibilidadService],
  exports: [DisponibilidadService],
})
export class DisponibilidadModule {}
