import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { catchError, throwError } from 'rxjs';
import {
  borrarComprobante,
  type ArchivoComprobante,
} from './comprobante-upload.util';

type RequestConArchivo = Request & { file?: ArchivoComprobante };

/**
 * Multer escribe el archivo antes de que se ejecuten los pipes de validacion.
 * Si el DTO o el id de la ruta son invalidos, el servicio nunca se ejecuta y
 * el archivo quedaria huerfano. Este interceptor lo elimina ante cualquier
 * error mientras el servicio no haya confirmado la transaccion.
 */
@Injectable()
export class LimpiarComprobanteInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(
      catchError((error: unknown) => {
        const request = context.switchToHttp().getRequest<RequestConArchivo>();
        if (request.file && !request.file.comprobanteConfirmado) {
          borrarComprobante(request.file.filename);
        }
        return throwError(() => error);
      }),
    );
  }
}
