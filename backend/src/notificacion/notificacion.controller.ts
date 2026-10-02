import { Controller, Get, Param, Patch, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../users/jwt-auth.guard';
import { NotificacionService } from './notificacion.service';

interface RequestWithUser extends Request { user?: { id: string } }

@Controller('notificaciones')
@UseGuards(JwtAuthGuard)
export class NotificacionController {
  constructor(private readonly service: NotificacionService) {}

  @Get()
  findMine(@Req() req: RequestWithUser) { return this.service.findMine(req.user!.id); }

  @Patch(':id/leida')
  markRead(@Param('id') id: string, @Req() req: RequestWithUser) { return this.service.markRead(id, req.user!.id); }
}
