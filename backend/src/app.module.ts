import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { CanchaModule } from './cancha/cancha.module';
import { DisponibilidadModule } from './disponibilidad/disponibilidad.module';
import { HorarioModule } from './horario/horario.module';
import { MailModule } from './mail/mail.module';
import { UsersModule } from './users/users.module';
import { ReservaModule } from './reserva/reserva.module';
import { DetalleReservaModule } from './detalle_reserva/detalle_reserva.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { PagoModule } from './pago/pago.module';
import { EventoModule } from './evento/evento.module';
import { NotificacionModule } from './notificacion/notificacion.module';
import { ReporteModule } from './reporte/reporte.module';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { CorrelationIdInterceptor } from './common/correlation-id.interceptor';

@Module({
  imports: [
    // 1. Cargar variables de entorno del .env
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    // 2. Conexión a PostgreSQL vía TypeORM
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const databaseUrl = configService.get<string>('DATABASE_URL');
        const sslEnabled = configService.get<string>('DB_SSL') === 'true' || Boolean(databaseUrl);
        const defaultPoolSize = process.env.VERCEL ? 1 : 10;

        return {
          type: 'postgres' as const,
          ...(databaseUrl
            ? { url: databaseUrl }
            : {
                host: configService.get<string>('DB_HOST') ?? 'localhost',
                port: Number(configService.get<string>('DB_PORT') ?? 5432),
                username: configService.get<string>('DB_USERNAME'),
                password: configService.get<string>('DB_PASSWORD'),
                database: configService.get<string>('DB_DATABASE'),
              }),
          ssl: sslEnabled ? { rejectUnauthorized: false } : false,
          extra: {
            max: Number(configService.get<string>('DB_POOL_MAX') ?? defaultPoolSize),
            connectionTimeoutMillis: 10_000,
            idleTimeoutMillis: 10_000,
          },
          autoLoadEntities: true,
          synchronize: configService.get<string>('DB_SYNCHRONIZE') === 'true',
          migrations: [__dirname + '/database/migrations/*{.ts,.js}'],
          migrationsRun: configService.get<string>('DB_MIGRATIONS_RUN') === 'true',
        };
      },
    }),
    UsersModule,
    AuthModule,
    MailModule,
    CanchaModule,
    HorarioModule,
    DisponibilidadModule,
    ReservaModule,
    DetalleReservaModule,
    AnalyticsModule,
    PagoModule,
    EventoModule,
    NotificacionModule,
    ReporteModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_INTERCEPTOR, useClass: CorrelationIdInterceptor },
  ],
})
export class AppModule {}
