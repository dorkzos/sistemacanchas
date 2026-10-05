import { Controller, Get, Post, Body, Patch, Param, Delete, ParseIntPipe, UseGuards } from '@nestjs/common';
import { DetalleReservaService } from './detalle_reserva.service';
import { CreateDetalleReservaDto } from './dto/create-detalle_reserva.dto';
import { UpdateDetalleReservaDto } from './dto/update-detalle_reserva.dto';
import { JwtAuthGuard, Roles, RolesGuard } from '../users/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';

@Controller('detalle-reserva')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DetalleReservaController {
  constructor(private readonly detalleReservaService: DetalleReservaService) {}

  @Post()
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  create(@Body() createDetalleReservaDto: CreateDetalleReservaDto) {
    return this.detalleReservaService.create(createDetalleReservaDto);
  }

  @Get()
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  findAll() {
    return this.detalleReservaService.findAll();
  }

  @Get(':id')
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.detalleReservaService.findOne(id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  update(@Param('id', ParseIntPipe) id: number, @Body() updateDetalleReservaDto: UpdateDetalleReservaDto) {
    return this.detalleReservaService.update(id, updateDetalleReservaDto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.detalleReservaService.remove(id);
  }
}
