import { Injectable } from '@nestjs/common';
import { CreateDetalleReservaDto } from './dto/create-detalle_reserva.dto';
import { UpdateDetalleReservaDto } from './dto/update-detalle_reserva.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { DetalleReserva } from './entities/detalle_reserva.entity';
import { DeepPartial, Repository } from 'typeorm';
import { Reserva } from '../reserva/entities/reserva.entity';

@Injectable()
export class DetalleReservaService {
  constructor(
    @InjectRepository(DetalleReserva)
    private readonly detalleReservaRepositorio: Repository<DetalleReserva>
  ){}

  async create(createDetalleReservaDto: CreateDetalleReservaDto) {
    const detalle = this.detalleReservaRepositorio.create({
      ...createDetalleReservaDto,
      reserva: { id_reserva: createDetalleReservaDto.id_reserva } as Reserva,
    } as DeepPartial<DetalleReserva>);
    return this.detalleReservaRepositorio.save(detalle);
  }

  async findAll() {
    return this.detalleReservaRepositorio.find({ relations: { reserva: true, cancha: true } });
  }

  async findOne(id: number) {
    return this.detalleReservaRepositorio.findOne({
      where: { id_detalle: id },
      relations: { reserva: true, cancha: true },
    });
  }

  async update(id: number, updateDetalleReservaDto: UpdateDetalleReservaDto) {
    const detalle = await this.detalleReservaRepositorio.preload({
      id_detalle: id,
      ...updateDetalleReservaDto,
      ...(updateDetalleReservaDto.id_reserva !== undefined
        ? { reserva: { id_reserva: updateDetalleReservaDto.id_reserva } as Reserva }
        : {}),
    } as DeepPartial<DetalleReserva>);
    return detalle ? this.detalleReservaRepositorio.save(detalle) : null;
  }

  async remove(id: number) {
    const detalle = await this.detalleReservaRepositorio.findOne({ where: { id_detalle: id } });
    if (!detalle) return null;
    await this.detalleReservaRepositorio.remove(detalle);
    return detalle;
  }
}
