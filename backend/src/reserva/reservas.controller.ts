import {
  Controller,
  Get,
  Inject,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Body,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAuthGuard, Roles, RolesGuard } from '../users/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';
import { CreateReservaClienteDto } from './dto/create-reserva-cliente.dto';
import { DisponibilidadQueryDto } from './dto/disponibilidad-query.dto';
import { ListarReservasQueryDto } from './dto/listar-reservas-query.dto';
import { ReservaPdfService } from './reserva-pdf.service';
import { ReservaService, UsuarioSolicitante } from './reserva.service';

interface RequestWithUser extends Request {
  user?: { id: string; rol: UserRole };
}

/**
 * API nueva del módulo de reservas. Se publica en /reservas para no romper el
 * contrato anterior /reserva que siguen usando pantallas y clientes antiguos.
 */
@Controller('reservas')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReservasController {
  constructor(
    @Inject(ReservaService)
    private readonly reservaService: ReservaService,
    @Inject(ReservaPdfService)
    private readonly pdfService: ReservaPdfService,
  ) {}

  @Get('disponibilidad')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  disponibilidad(@Query() query: DisponibilidadQueryDto) {
    return this.reservaService.obtenerDisponibilidad(
      query.canchaId,
      query.fecha,
    );
  }

  @Get('mis-reservas')
  @Roles(UserRole.CLIENTE)
  misReservas(@Req() req: RequestWithUser) {
    return this.reservaService.listarMisReservas(req.user!.id);
  }

  @Get()
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  listar(@Query() query: ListarReservasQueryDto) {
    return this.reservaService.listarReservasStaff(query);
  }

  @Post()
  @Roles(UserRole.CLIENTE)
  crear(
    @Body() dto: CreateReservaClienteDto,
    @Req() req: RequestWithUser,
  ) {
    return this.reservaService.crearReservaCliente(dto, req.user!.id);
  }

  @Get(':id/detalle/pdf')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  async descargarDetallePdf(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: RequestWithUser,
    @Res() respuesta: Response,
  ): Promise<void> {
    const usuario: UsuarioSolicitante = {
      id: req.user!.id,
      rol: req.user!.rol,
    };
    const constancia = await this.reservaService.obtenerDetalleReserva(
      id,
      usuario,
    );
    if (!constancia) {
      respuesta
        .status(404)
        .json({ message: 'La reserva no tiene una constancia disponible.' });
      return;
    }
    const { buffer, nombreArchivo } = await this.pdfService.generarDetalle({
      ...constancia,
      horas: Number(constancia.horas) || 0,
    });
    respuesta.setHeader('Content-Type', 'application/pdf');
    respuesta.setHeader(
      'Content-Disposition',
      `inline; filename="${nombreArchivo.replace(/[^A-Za-z0-9._-]/g, '')}"`,
    );
    respuesta.setHeader('Content-Length', String(buffer.length));
    respuesta.setHeader('Cache-Control', 'private, no-store');
    respuesta.setHeader('X-Content-Type-Options', 'nosniff');
    respuesta.end(buffer);
  }

  @Get(':id/detalle')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  detalle(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: RequestWithUser,
  ) {
    return this.reservaService.obtenerDetalleReserva(id, {
      id: req.user!.id,
      rol: req.user!.rol,
    });
  }

  @Get(':id')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  obtener(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: RequestWithUser,
  ) {
    return this.reservaService.obtenerReserva(id, {
      id: req.user!.id,
      rol: req.user!.rol,
    });
  }

  @Patch(':id/cancelar')
  @Roles(UserRole.CLIENTE)
  cancelar(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: RequestWithUser,
  ) {
    return this.reservaService.cancelarReservaNueva(id, {
      id: req.user!.id,
      rol: req.user!.rol,
    });
  }
}
