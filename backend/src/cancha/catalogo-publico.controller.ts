import { Controller, Get, Inject } from '@nestjs/common';
import { CanchaService } from './cancha.service';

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
}
