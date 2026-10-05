import { Controller, Get, Post, Body, Patch, Param, ParseIntPipe, UseGuards, Req, ForbiddenException, Inject } from '@nestjs/common';
import type { Request } from 'express';
import { ReservaService } from './reserva.service';
import { CreateReservaDto } from './dto/create-reserva.dto';
import { UpdateReservaDto } from './dto/update-reserva.dto';
import { JwtAuthGuard, Roles, RolesGuard } from '../users/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';

interface RequestWithUser extends Request { user?: { id: string; rol: UserRole } }

@Controller('reserva')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReservaController {
  constructor(
    @Inject(ReservaService)
    private readonly reservaService: ReservaService,
  ) {}

  @Post()
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  create(@Body() createReservaDto: CreateReservaDto, @Req() req: RequestWithUser) {
    if (req.user?.rol === UserRole.CLIENTE && req.user.id !== createReservaDto.id_usuario) {
      throw new ForbiddenException('Un cliente solo puede crear reservas a su nombre.');
    }
    return this.reservaService.crearReserva(createReservaDto);
  }

  @Get()
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  findAll() {
    return this.reservaService.listarReservas();
  }

  @Get('mias')
  @Roles(UserRole.CLIENTE)
  findMine(@Req() req: RequestWithUser) {
    return this.reservaService.listarReservasDeUsuario(req.user!.id);
  }

  @Get(':id')
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.reservaService.listarUnaReserva(id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  update(@Param('id', ParseIntPipe) id: number, @Body() updateReservaDto: UpdateReservaDto) {
    return this.reservaService.actualizarReserva(id, updateReservaDto);
  }

  @Patch(':id/cancelar')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  cancelarReserva(@Param('id', ParseIntPipe) id:number, @Req() req: RequestWithUser){
    return this.reservaService.cancelarReserva(id, req.user?.rol === UserRole.CLIENTE ? req.user.id : undefined);
  }


}
