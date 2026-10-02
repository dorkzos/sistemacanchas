import { Injectable } from '@nestjs/common';
import { AnalyticsQueryDto } from '../analytics/dto/analytics-query.dto';
import { AnalyticsService } from '../analytics/analytics.service';

@Injectable()
export class ReporteService {
  constructor(private readonly analyticsService: AnalyticsService) {}

  async reservas(query: AnalyticsQueryDto) {
    return { tipo: 'reservas', generadoEn: new Date().toISOString(), contenido: await this.analyticsService.reservas(query) };
  }

  async pagos(query: AnalyticsQueryDto) {
    return { tipo: 'pagos', generadoEn: new Date().toISOString(), contenido: await this.analyticsService.pagos(query) };
  }

  async canchas(query: AnalyticsQueryDto) {
    return { tipo: 'uso-de-canchas', generadoEn: new Date().toISOString(), contenido: await this.analyticsService.graficosCanchas(query) };
  }
}
