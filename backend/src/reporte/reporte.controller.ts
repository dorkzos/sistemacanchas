import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AnalyticsQueryDto } from '../analytics/dto/analytics-query.dto';
import { JwtAuthGuard, Roles, RolesGuard } from '../users/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';
import { ReporteService } from './reporte.service';

@Controller('reportes')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
export class ReporteController {
  constructor(private readonly reporteService: ReporteService) {}

  @Get('reservas')
  reservas(@Query() query: AnalyticsQueryDto) { return this.reporteService.reservas(query); }

  @Get('pagos')
  pagos(@Query() query: AnalyticsQueryDto) { return this.reporteService.pagos(query); }

  @Get('canchas')
  canchas(@Query() query: AnalyticsQueryDto) { return this.reporteService.canchas(query); }
}
