import { Controller, Get, Inject, NotFoundException, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CanchaService } from './cancha.service';
import { rutaImagen } from './cancha-imagen.util';

/** Solo lectura y sin datos personales: catálogo visible antes de iniciar sesión. */
@Controller('public/canchas')
export class CatalogoPublicoController {
  constructor(
    @Inject(CanchaService)
    private readonly canchaService: CanchaService,
  ) {}

  @Get()
  listarDisponibles() {
    return this.canchaService.findCatalogoPublico();
  }

  // Sirve las fotos de las canchas. Es público porque un <img> no puede enviar el token.
  @Get('imagen/:archivo')
  verImagen(@Param('archivo') archivo: string, @Res() res: Response) {
    const ruta = rutaImagen(archivo);
    if (!ruta) throw new NotFoundException('Imagen no encontrada');

    res.set({
      // El frontend (otro puerto) carga la imagen: permitir uso entre orígenes
      'Cross-Origin-Resource-Policy': 'cross-origin',
      // El nombre cambia en cada subida, así que se puede cachear sin riesgo
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
    return res.sendFile(ruta);
  }
}
