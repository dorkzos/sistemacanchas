import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Patch,
  Delete,
  Query,
  ParseIntPipe,
  UseGuards,
  Inject,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CanchaService } from './cancha.service';
import { opcionesSubidaImagen } from './cancha-imagen.util';
import { CreateCanchaDto } from './dto/create-cancha.dto';
import { UpdateCanchaDto } from './dto/update-cancha.dto';
import { UpdateEstadoCanchaDto } from './dto/update-estado-cancha.dto';
import { FiltroCanchaDto } from './dto/filtro-cancha.dto';
import { JwtAuthGuard, Roles, RolesGuard } from '../users/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';

@Controller('canchas')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CanchaController {
  constructor(
    @Inject(CanchaService)
    private readonly canchaService: CanchaService,
  ) {}

  // R-1: POST /canchas  (solo administrador -> ver nota de seguridad al final)
  @Post()
  @Roles(UserRole.ADMINISTRADOR)
  create(@Body() dto: CreateCanchaDto) {
    return this.canchaService.create(dto);
  }

  // RF-4 / RC-08: GET /canchas (cualquier usuario autenticado)
  @Get()
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  findAll(@Query() filtro: FiltroCanchaDto) {
    return this.canchaService.findAll(filtro);
  }

  // RF-7 / RF-9: GET /canchas/disponibles  (uso cliente)
  @Get('disponibles')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  findDisponibles(@Query() filtro: FiltroCanchaDto) {
    return this.canchaService.findDisponiblesParaCliente(filtro);
  }

  // RF-4: GET /canchas/:id
  @Get(':id')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.canchaService.findOne(id);
  }

  // RF-2: PATCH /canchas/:id
  @Patch(':id')
  @Roles(UserRole.ADMINISTRADOR)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCanchaDto) {
    return this.canchaService.update(id, dto);
  }

  // RF-3: PATCH /canchas/:id/estado
  @Patch(':id/estado')
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  updateEstado(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateEstadoCanchaDto,
  ) {
    return this.canchaService.updateEstado(id, dto);
  }

  // Foto de la cancha: POST /canchas/:id/imagen  (multipart/form-data, campo "imagen")
  @Post(':id/imagen')
  @Roles(UserRole.ADMINISTRADOR)
  @UseInterceptors(FileInterceptor('imagen', opcionesSubidaImagen))
  subirImagen(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() archivo: Express.Multer.File,
  ) {
    return this.canchaService.setImagen(id, archivo);
  }

  // DELETE /canchas/:id/imagen  -> quita la foto
  @Delete(':id/imagen')
  @Roles(UserRole.ADMINISTRADOR)
  quitarImagen(@Param('id', ParseIntPipe) id: number) {
    return this.canchaService.removeImagen(id);
  }

  @Delete(':id')
  @Roles(UserRole.ADMINISTRADOR)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.canchaService.remove(id);
  }
}
