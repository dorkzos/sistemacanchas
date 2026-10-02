import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { Notificacion } from './entities/notificacion.entity';

@Injectable()
export class NotificacionService {
  constructor(@InjectRepository(Notificacion) private readonly repository: Repository<Notificacion>) {}

  findMine(userId: string) {
    return this.repository.find({ where: { usuario: { id: userId } }, order: { createdAt: 'DESC' } });
  }

  async markRead(id: string, userId: string) {
    const notificacion = await this.repository.findOne({ where: { idNotificacion: id, usuario: { id: userId } } });
    if (!notificacion) throw new NotFoundException('La notificación no existe.');
    notificacion.leida = true;
    return this.repository.save(notificacion);
  }

  create(userId: string, tipo: string, mensaje: string) {
    return this.repository.save(this.repository.create({ usuario: { id: userId } as User, tipo, mensaje, leida: false }));
  }
}
