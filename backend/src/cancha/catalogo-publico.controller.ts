import { Controller, Get } from '@nestjs/common';
import { CanchaService } from './cancha.service';

/** Solo lectura y sin datos personales: catálogo visible antes de iniciar sesión. */
@Controller('public/canchas')
export class CatalogoPublicoController {
  constructor(private readonly canchaService: CanchaService) {}

  @Get()
  listarDisponibles() {
    return this.canchaService.findCatalogoPublico();
  }
}
