import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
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
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  asignar(
    @Param('codCancha', ParseIntPipe) codCancha: number,
    @Body() dto: AsignarHorarioDto,
  ) {
    if (dto.codHorario) {
      return this.disponibilidadService.asignar(codCancha, dto.codHorario);
    }
    if (!dto.diaSemana || !dto.horaInicio || !dto.horaFin) {
      throw new BadRequestException(
        'Envía codHorario o los datos de la franja: diaSemana, horaInicio y horaFin.',
      );
    }
    return this.disponibilidadService.crearYAsignar(codCancha, {
      diaSemana: dto.diaSemana,
      horaInicio: dto.horaInicio,
      horaFin: dto.horaFin,
      activo: dto.activo,
    });
  }

  @Get()
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  listar(@Param('codCancha', ParseIntPipe) codCancha: number) {
    return this.disponibilidadService.horariosDeCancha(codCancha);
  }

  @Delete(':codHorario')
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  quitar(
    @Param('codCancha', ParseIntPipe) codCancha: number,
    @Param('codHorario', ParseIntPipe) codHorario: number,
  ) {
    return this.disponibilidadService.quitar(codCancha, codHorario);
  }
}
