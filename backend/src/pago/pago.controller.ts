import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard, Roles, RolesGuard } from '../users/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';
import { CreatePagoDto } from './dto/create-pago.dto';
import { HistoryQueryDto } from './dto/history-query.dto';
import { PagoService } from './pago.service';

interface RequestWithUser extends Request { user?: { id: string; rol: UserRole } }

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
  @Roles(UserRole.CLIENTE)
  getPendingReservations(@Req() req: RequestWithUser) {
    return this.pagoService.getPendingReservations(req.user!.id);
  }

  @Get('reservas/:id')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  getReservationDetail(@Param('id', ParseIntPipe) id: number, @Req() req: RequestWithUser) {
    const clienteId = req.user?.rol === UserRole.CLIENTE ? req.user.id : undefined;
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
    const clienteId = req.user?.rol === UserRole.CLIENTE ? req.user.id : undefined;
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

  @Get(':id/comprobante')
  @Roles(UserRole.CLIENTE, UserRole.ADMINISTRADOR, UserRole.EMPLEADO)
  getReceipt(@Param('id', ParseIntPipe) id: number, @Req() req: RequestWithUser) {
    const clienteId = req.user?.rol === UserRole.CLIENTE ? req.user.id : undefined;
    return this.pagoService.getReceipt(id, clienteId);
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
  findOne(@Param('id', ParseIntPipe) id: number, @Req() req: RequestWithUser) {
    const clienteId = req.user?.rol === UserRole.CLIENTE ? req.user.id : undefined;
    return this.pagoService.findOne(id, clienteId);
  }
}
