import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { DisponibilidadService } from './disponibilidad.service';
import { AsignarHorarioDto } from './dto/asignar-horario.dto';
import { JwtAuthGuard, Roles, RolesGuard } from '../users/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';

// RF-5/RF-6/RF-8: gestión de la relación cancha <-> horario
@Controller('canchas/:codCancha/horarios')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DisponibilidadController {
  constructor(private readonly disponibilidadService: DisponibilidadService) {}

  @Post()
  @Roles(UserRole.ADMINISTRADOR)
  asignar(
    @Param('codCancha', ParseIntPipe) codCancha: number,
    @Body() dto: AsignarHorarioDto,
  ) {
    return this.disponibilidadService.asignar(codCancha, dto.codHorario);
  }

  @Get()
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  listar(@Param('codCancha', ParseIntPipe) codCancha: number) {
    return this.disponibilidadService.horariosDeCancha(codCancha);
  }

  @Delete(':codHorario')
  @Roles(UserRole.ADMINISTRADOR)
  quitar(
    @Param('codCancha', ParseIntPipe) codCancha: number,
    @Param('codHorario', ParseIntPipe) codHorario: number,
  ) {
    return this.disponibilidadService.quitar(codCancha, codHorario);
  }
}
