import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Patch,
  Delete,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { HorarioService } from './horario.service';
import { CreateHorarioDto } from './dto/create-horario.dto';
import { UpdateHorarioDto } from './dto/update-horario.dto';
import { JwtAuthGuard, Roles, RolesGuard } from '../users/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';

@Controller('horarios')
@UseGuards(JwtAuthGuard, RolesGuard)
export class HorarioController {
  constructor(private readonly horarioService: HorarioService) {}

  @Post()
  @Roles(UserRole.ADMINISTRADOR)
  create(@Body() dto: CreateHorarioDto) {
    return this.horarioService.create(dto);
  }

  @Get()
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  findAll() {
    return this.horarioService.findAll();
  }

  @Get(':id')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.horarioService.findOne(id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMINISTRADOR)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateHorarioDto) {
    return this.horarioService.update(id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMINISTRADOR)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.horarioService.remove(id);
  }
}
