import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { JwtAuthGuard, RolesGuard } from '../users/jwt-auth.guard';
import { ReporteController } from './reporte.controller';
import { ReporteService } from './reporte.service';

@Module({
  imports: [AuthModule, AnalyticsModule],
  controllers: [ReporteController],
  providers: [ReporteService, JwtAuthGuard, RolesGuard],
})
export class ReporteModule {}
