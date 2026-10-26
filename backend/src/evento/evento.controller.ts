import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard, Roles, RolesGuard } from '../users/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';
import { CreateEventoDto } from './dto/create-evento.dto';
import { EventoQueryDto } from './dto/evento-query.dto';
import { UpdateEventoDto } from './dto/update-evento.dto';
import { EventoService } from './evento.service';

interface RequestWithUser extends Request { user?: { id: string } }

@Controller('eventos')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
export class EventoController {
  constructor(private readonly eventoService: EventoService) {}

  @Post()
  create(@Body() dto: CreateEventoDto, @Req() req: RequestWithUser) { return this.eventoService.create(dto, req.user!.id); }

  @Get()
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO, UserRole.CLIENTE)
  findAll() { return this.eventoService.findAll(); }

  @Get('resumen')
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO, UserRole.CLIENTE)
  resumen(@Query() query: EventoQueryDto) { return this.eventoService.resumen(query.desde, query.hasta); }

  @Get(':id')
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO, UserRole.CLIENTE)
  findOne(@Param('id', ParseIntPipe) id: number) { return this.eventoService.findOne(id); }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateEventoDto) { return this.eventoService.update(id, dto); }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) { return this.eventoService.remove(id); }
}
