import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { Observable, catchError, throwError } from 'rxjs';

@Injectable()
export class CorrelationIdInterceptor implements NestInterceptor {
  private readonly logger = new Logger(CorrelationIdInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const recibido = request.header('x-correlation-id');
    const correlationId = recibido && /^[A-Za-z0-9_-]{8,100}$/.test(recibido)
      ? recibido
      : randomUUID();
    response.setHeader('x-correlation-id', correlationId);

    return next.handle().pipe(catchError((error: unknown) => {
      const nombre = error instanceof Error ? error.name : 'Error';
      this.logger.error(`[${correlationId}] ${request.method} ${request.originalUrl} - ${nombre}`);
      return throwError(() => error);
    }));
  }
}
