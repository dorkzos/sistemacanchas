import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Cancha } from './cancha.entity';
import { Disponibilidad } from '../disponibilidad/disponibilidad.entity';
import { CanchaService } from './cancha.service';
import { CanchaController } from './cancha.controller';
import { CatalogoPublicoController } from './catalogo-publico.controller';
import { CanchaImagenStorageService } from './cancha-imagen-storage.service';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([Cancha, Disponibilidad])],
  controllers: [CatalogoPublicoController, CanchaController],
  providers: [CanchaService, CanchaImagenStorageService],
  exports: [CanchaService], // para que el futuro módulo de Reservas lo use (RC-10)
})
export class CanchaModule {}
