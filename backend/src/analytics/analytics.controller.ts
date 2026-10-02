import { Controller, Get, Logger, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard, Roles, RolesGuard } from '../users/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';
import { AnalyticsQueryDto } from './dto/analytics-query.dto';
import { AnalyticsService } from './analytics.service';

interface RequestWithUser extends Request { user?: { id: string } }

@Controller('analitica')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMINISTRADOR)
export class AnalyticsController {
  private readonly logger = new Logger(AnalyticsController.name);

  constructor(private readonly analyticsService: AnalyticsService) {}

  private async registrarConsulta<T>(tipo: string, usuarioId: string | undefined, consulta: () => Promise<T>): Promise<T> {
    const fecha = new Date().toISOString();
    const inicio = Date.now();
    try {
      const resultado = await consulta();
      this.logger.log(JSON.stringify({ fecha, usuarioId, tipoConsulta: tipo, resultado: 'exito', duracionMs: Date.now() - inicio }));
      return resultado;
    } catch (error) {
      this.logger.warn(JSON.stringify({ fecha, usuarioId, tipoConsulta: tipo, resultado: 'fallo', duracionMs: Date.now() - inicio }));
      throw error;
    }
  }

  @Get('dashboard')
  dashboard(@Query() query: AnalyticsQueryDto, @Req() request: RequestWithUser) {
    return this.registrarConsulta('dashboard', request.user?.id, () => this.analyticsService.dashboard(query));
  }

  @Get('predictivos')
  predictivos(@Query() query: AnalyticsQueryDto, @Req() request: RequestWithUser) {
    return this.registrarConsulta('predictivos', request.user?.id, () => this.analyticsService.predictivos(query));
  }

  @Get('estadisticas/reservas')
  reservas(@Query() query: AnalyticsQueryDto, @Req() request: RequestWithUser) {
    return this.registrarConsulta('estadisticas_reservas', request.user?.id, () => this.analyticsService.reservas(query));
  }

  @Get('estadisticas/pagos')
  pagos(@Query() query: AnalyticsQueryDto, @Req() request: RequestWithUser) {
    return this.registrarConsulta('estadisticas_pagos', request.user?.id, () => this.analyticsService.pagos(query));
  }

  @Get('estadisticas/clientes')
  clientes(@Query() query: AnalyticsQueryDto, @Req() request: RequestWithUser) {
    return this.registrarConsulta('estadisticas_clientes', request.user?.id, () => this.analyticsService.clientes(query));
  }

  @Get('graficos/canchas')
  graficosCanchas(@Query() query: AnalyticsQueryDto, @Req() request: RequestWithUser) {
    return this.registrarConsulta('graficos_canchas', request.user?.id, () => this.analyticsService.graficosCanchas(query));
  }

  @Get('graficos/reservas')
  graficosReservas(@Query() query: AnalyticsQueryDto, @Req() request: RequestWithUser) {
    return this.registrarConsulta('graficos_reservas', request.user?.id, () => this.analyticsService.graficosReservas(query));
  }

  @Get('indicadores/cambio-precio')
  cambioPrecio(@Req() request: RequestWithUser) {
    return this.registrarConsulta('indicador_cambio_precio', request.user?.id, () => this.analyticsService.cambioPrecio());
  }
}
