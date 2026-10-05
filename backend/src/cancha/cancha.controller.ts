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
} from '@nestjs/common';
import { CanchaService } from './cancha.service';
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

  // RF-4 / RC-08: GET /canchas  (uso administrador/empleado)
  @Get()
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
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
  @Roles(UserRole.ADMINISTRADOR)
  updateEstado(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateEstadoCanchaDto,
  ) {
    return this.canchaService.updateEstado(id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMINISTRADOR)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.canchaService.remove(id);
  }
}
