import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../users/jwt-auth.guard';
import { Notificacion } from './entities/notificacion.entity';
import { NotificacionController } from './notificacion.controller';
import { NotificacionService } from './notificacion.service';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([Notificacion])],
  controllers: [NotificacionController],
  providers: [NotificacionService, JwtAuthGuard],
  exports: [NotificacionService],
})
export class NotificacionModule {}
