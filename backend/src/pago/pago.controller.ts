import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { JwtAuthGuard, Roles, RolesGuard } from '../users/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';
import {
  opcionesComprobante,
  type ArchivoComprobante,
} from './comprobante-upload.util';
import { LimpiarComprobanteInterceptor } from './comprobante-upload.interceptor';
import { CreatePagoDto } from './dto/create-pago.dto';
import { HistoryQueryDto } from './dto/history-query.dto';
import { SubirComprobanteDto } from './dto/subir-comprobante.dto';
import { VerificarPagoDto } from './dto/verificar-pago.dto';
import { PagoService } from './pago.service';
import { esStaff } from '../reserva/reserva.constants';

interface RequestWithUser extends Request {
  user?: { id: string; rol: UserRole };
}

@Controller('pagos')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PagoController {
  constructor(private readonly pagoService: PagoService) {}

  @Get('metodos')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  getMethods() {
    return this.pagoService.getMethods();
  }

  @Get('pendientes')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  getPending(@Req() req: RequestWithUser) {
    return esStaff(req.user?.rol)
      ? this.pagoService.getPendientesVerificacion()
      : this.pagoService.getPendingReservations(req.user!.id);
  }

  @Get('pendientes-verificacion')
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  getPendingVerification() {
    return this.pagoService.getPendientesVerificacion();
  }

  @Get('reservas/:id')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  getReservationDetail(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: RequestWithUser,
  ) {
    const clienteId =
      req.user?.rol === UserRole.CLIENTE ? req.user.id : undefined;
    return this.pagoService.getReservationDetail(id, clienteId);
  }

  @Get('saldo')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  getBalance(@Req() req: RequestWithUser) {
    return this.pagoService.getBalance(req.user!.id);
  }

  @Get('historial')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  getHistory(@Req() req: RequestWithUser, @Query() query: HistoryQueryDto) {
    const clienteId =
      req.user?.rol === UserRole.CLIENTE ? req.user.id : undefined;
    return this.pagoService.getHistory(clienteId, query);
  }

  @Get('admin/indicadores')
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  getAdminIndicators(@Query() query: HistoryQueryDto) {
    return this.pagoService.getAdminIndicators(query);
  }

  @Get('admin/conciliacion')
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  getReconciliation() {
    return this.pagoService.getReconciliation();
  }

  @Get(':id/auditoria')
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  getAudit(@Param('id', ParseIntPipe) id: number) {
    return this.pagoService.getAudit(id);
  }

  @Get(':id/comprobante-archivo')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  async getUploadedReceipt(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: RequestWithUser,
    @Res() response: Response,
  ): Promise<void> {
    const archivo = await this.pagoService.obtenerArchivoComprobante(id, {
      id: req.user!.id,
      rol: req.user!.rol,
    });
    response.setHeader('Content-Type', archivo.mime);
    const extensionArchivo =
      archivo.nombre.slice(archivo.nombre.lastIndexOf('.')).toLowerCase() || '';
    response.setHeader(
      'Content-Disposition',
      `inline; filename="comprobante-${id}${extensionArchivo.replace(/[^a-z0-9.]/g, '')}"`,
    );
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.sendFile(archivo.ruta);
  }

  @Get(':id/comprobante')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  getReceipt(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: RequestWithUser,
  ) {
    const clienteId =
      req.user?.rol === UserRole.CLIENTE ? req.user.id : undefined;
    return this.pagoService.getReceipt(id, clienteId);
  }

  @Patch(':id/verificar')
  @Roles(UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  verificar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: VerificarPagoDto,
    @Req() req: RequestWithUser,
  ) {
    return this.pagoService.verificarPago(id, dto, {
      id: req.user!.id,
      rol: req.user!.rol,
    });
  }

  @Post()
  @Roles(UserRole.CLIENTE)
  create(
    @Body() dto: CreatePagoDto,
    @Req() req: RequestWithUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.pagoService.create(dto, req.user!.id, idempotencyKey, req.ip);
  }

  @Get()
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  findAll(@Req() req: RequestWithUser) {
    return req.user?.rol === UserRole.CLIENTE
      ? this.pagoService.findAllForUser(req.user.id)
      : this.pagoService.findAll();
  }

  @Get(':id')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: RequestWithUser,
  ) {
    const clienteId =
      req.user?.rol === UserRole.CLIENTE ? req.user.id : undefined;
    return this.pagoService.findOne(id, clienteId);
  }
}

/**
 * La ruta del contrato nuevo vive bajo /reservas/:id/comprobante, pero su
 * lógica pertenece a pagos. Se declara en este módulo para evitar un ciclo de
 * dependencias entre ReservaModule y PagoModule.
 */
@Controller('reservas')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReservaComprobanteController {
  constructor(private readonly pagoService: PagoService) {}

  @Post(':id/comprobante')
  @Roles(UserRole.CLIENTE)
  @UseInterceptors(
    FileInterceptor('comprobante', opcionesComprobante),
    LimpiarComprobanteInterceptor,
  )
  subir(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubirComprobanteDto,
    @UploadedFile() archivo: ArchivoComprobante | undefined,
    @Req() req: RequestWithUser,
  ) {
    if (!archivo) {
      throw new BadRequestException(
        'Debe adjuntar el comprobante de pago.',
      );
    }
    return this.pagoService.subirComprobante(id, req.user!, archivo, dto.referencia);
  }
}
