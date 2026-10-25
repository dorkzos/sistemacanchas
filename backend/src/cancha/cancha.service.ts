import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cancha, EstadoCancha } from './cancha.entity';
import { CreateCanchaDto } from './dto/create-cancha.dto';
import { UpdateCanchaDto } from './dto/update-cancha.dto';
import { UpdateEstadoCanchaDto } from './dto/update-estado-cancha.dto';
import { FiltroCanchaDto } from './dto/filtro-cancha.dto';
import { Disponibilidad } from '../disponibilidad/disponibilidad.entity';
import {
  URL_IMAGENES,
  borrarArchivo,
  borrarImagen,
} from './cancha-imagen.util';

export type CanchaCatalogoPublico = {
  cod_cancha: number;
  nombre: string;
  descripcion: string | null;
  tipo: string;
  superficie: string;
  precio_hora: number;
  cubierta: string | null;
  estado: EstadoCancha;
  imagen_url: string | null;
};

@Injectable()
export class CanchaService {
  constructor(
    @InjectRepository(Cancha)
    private readonly canchaRepo: Repository<Cancha>,
    @InjectRepository(Disponibilidad)
    private readonly disponibilidadRepo: Repository<Disponibilidad>,
  ) {}

  // R-1: Registro de canchas
  async create(dto: CreateCanchaDto): Promise<Cancha> {
    const nombreCancha = dto.nombreCancha.trim();
    if (!nombreCancha) {
      throw new BadRequestException(
        'El nombre de la cancha es obligatorio.',
      );
    }
    const existente = await this.canchaRepo.findOne({
      where: { nombreCancha },
    });
    if (existente) {
      // Flujo alternativo: "Identificador de cancha repetido"
      throw new ConflictException(
        `Ya existe una cancha registrada con el nombre "${nombreCancha}"`,
      );
    }

    const cancha = this.canchaRepo.create({
      ...dto,
      nombreCancha,
      descripcion: dto.descripcion?.trim() || null,
      cubierta: dto.cubierta ?? 'NO',
      estado: (dto.estado as EstadoCancha) ?? EstadoCancha.DISPONIBLE,
    });
    return this.canchaRepo.save(cancha);
  }

  // RF-4 / RC-08: Consulta de canchas (cualquier usuario autenticado)
  async findAll(filtro?: FiltroCanchaDto): Promise<Cancha[]> {
    const where = filtro?.tipoCancha
      ? { tipoCancha: filtro.tipoCancha }
      : {};
    const canchas = await this.canchaRepo.find({
      where,
      relations: { disponibilidades: { horario: true } },
      order: { nombreCancha: 'ASC' },
    });
    for (const cancha of canchas) {
      this.ordenarHorarios(cancha);
    }
    return canchas;
  }

  // RF-7: Consulta para el cliente -> solo canchas habilitadas (Disponible)
  async findDisponiblesParaCliente(filtro?: FiltroCanchaDto): Promise<Cancha[]> {
    const query = this.canchaRepo
      .createQueryBuilder('cancha')
      .leftJoinAndSelect('cancha.disponibilidades', 'disponibilidad')
      .leftJoinAndSelect('disponibilidad.horario', 'horario')
      .where('cancha.estado = :estado', { estado: EstadoCancha.DISPONIBLE })
      .orderBy('cancha.nombreCancha', 'ASC')
      .addOrderBy('horario.diaSemana', 'ASC')
      .addOrderBy('horario.horaInicio', 'ASC');

    if (filtro?.tipoCancha) {
      query.andWhere('cancha.tipoCancha = :tipo', { tipo: filtro.tipoCancha });
    }
    return query.getMany();
  }

  /** Catálogo público: expone solo datos necesarios para consultar canchas disponibles. */
  async findCatalogoPublico(): Promise<CanchaCatalogoPublico[]> {
    const canchas = await this.canchaRepo.find({
      where: { estado: EstadoCancha.DISPONIBLE },
      select: {
        codCancha: true,
        nombreCancha: true,
        descripcion: true,
        tipoCancha: true,
        tipoSuelo: true,
        precioHora: true,
        cubierta: true,
        estado: true,
        imagenUrl: true,
      },
      order: { nombreCancha: 'ASC' },
    });

    return canchas.map((cancha) => ({
      cod_cancha: cancha.codCancha,
      nombre: cancha.nombreCancha ?? '',
      descripcion: cancha.descripcion ?? null,
      tipo: cancha.tipoCancha ?? '',
      superficie: cancha.tipoSuelo ?? '',
      precio_hora: Number.isFinite(Number(cancha.precioHora)) ? Number(cancha.precioHora) : 0,
      cubierta: cancha.cubierta ?? null,
      estado: cancha.estado,
      imagen_url: cancha.imagenUrl ?? null,
    }));
  }

  async findOne(codCancha: number): Promise<Cancha> {
    const cancha = await this.canchaRepo.findOne({
      where: { codCancha },
      relations: { disponibilidades: { horario: true } },
    });
    if (!cancha) {
      // Flujo alternativo: "Cancha no encontrada"
      throw new NotFoundException(`No se encontró la cancha con código ${codCancha}`);
    }
    this.ordenarHorarios(cancha);
    return cancha;
  }

  // RF-2: Modificación de canchas
  async update(codCancha: number, dto: UpdateCanchaDto): Promise<Cancha> {
    const cancha = await this.findOne(codCancha);
    const nombreCancha =
      dto.nombreCancha !== undefined ? dto.nombreCancha.trim() : undefined;
    if (dto.nombreCancha !== undefined && !nombreCancha) {
      throw new BadRequestException(
        'El nombre de la cancha es obligatorio.',
      );
    }

    if (nombreCancha && nombreCancha !== cancha.nombreCancha) {
      const duplicada = await this.canchaRepo.findOne({
        where: { nombreCancha },
      });
      if (duplicada) {
        throw new ConflictException(
          `Ya existe una cancha registrada con el nombre "${nombreCancha}"`,
        );
      }
    }

    Object.assign(cancha, dto, {
      ...(nombreCancha !== undefined ? { nombreCancha } : {}),
      ...(dto.descripcion !== undefined
        ? { descripcion: dto.descripcion?.trim() || null }
        : {}),
    });
    return this.canchaRepo.save(cancha);
  }

  // RF-3 / RNF-04: Actualizar estado de una cancha
  async updateEstado(codCancha: number, dto: UpdateEstadoCanchaDto): Promise<Cancha> {
    const cancha = await this.findOne(codCancha);

    if (
      dto.estado !== EstadoCancha.DISPONIBLE &&
      cancha.estado === EstadoCancha.DISPONIBLE
    ) {
      // Flujo alternativo: "La cancha tiene una reserva vigente"
      // NOTA: aquí se debe consultar al módulo de Reservas (fuera de este
      // servicio). Se deja el punto de integración marcado explícitamente:
      const tieneReservaVigente = await this.tieneReservaVigente(codCancha);
      if (tieneReservaVigente) {
        throw new BadRequestException(
          'No se puede cambiar el estado: la cancha tiene una reserva vigente',
        );
      }
    }

    cancha.estado = dto.estado;
    return this.canchaRepo.save(cancha);
  }

  // RC-09: Validación del estado antes de una reserva.
  // Este método está pensado para ser llamado desde el módulo de Reservas.
  async estaDisponible(codCancha: number): Promise<boolean> {
    const cancha = await this.findOne(codCancha);
    return cancha.estado === EstadoCancha.DISPONIBLE;
  }

  private ordenarHorarios(cancha: Cancha): void {
    cancha.disponibilidades?.sort((a, b) => {
      const diaA = a.horario?.diaSemana ?? 0;
      const diaB = b.horario?.diaSemana ?? 0;
      if (diaA !== diaB) return diaA - diaB;
      return String(a.horario?.horaInicio ?? '').localeCompare(
        String(b.horario?.horaInicio ?? ''),
      );
    });
  }

  // Punto de integración con el futuro módulo de Reservas (RC-10).
  // Por ahora retorna false; reemplazar por una consulta real cuando
  // exista la tabla/servicio de reservas.
  private async tieneReservaVigente(_codCancha: number): Promise<boolean> {
    return false;
  }

  // Foto de la cancha: guarda el archivo recibido y actualiza imagen_url
  async setImagen(
    codCancha: number,
    archivo?: Express.Multer.File,
  ): Promise<Cancha> {
    if (!archivo) {
      throw new BadRequestException('Debes enviar una imagen en el campo "imagen"');
    }

    let cancha: Cancha;
    try {
      cancha = await this.findOne(codCancha);
    } catch (error) {
      borrarArchivo(archivo.filename); // la cancha no existe: no dejar el archivo huérfano
      throw error;
    }

    const anterior = cancha.imagenUrl;
    cancha.imagenUrl = `${URL_IMAGENES}/${archivo.filename}`;
    const guardada = await this.canchaRepo.save(cancha);

    borrarImagen(anterior); // elimina la foto anterior para no acumular archivos
    return guardada;
  }

  // Quita la foto de la cancha (vuelve a mostrarse la imagen genérica del deporte)
  async removeImagen(codCancha: number): Promise<Cancha> {
    const cancha = await this.findOne(codCancha);
    const anterior = cancha.imagenUrl;
    cancha.imagenUrl = null;
    const guardada = await this.canchaRepo.save(cancha);
    borrarImagen(anterior);
    return guardada;
  }

  async remove(codCancha: number): Promise<void> {
    const cancha = await this.findOne(codCancha);
    const imagen = cancha.imagenUrl;
    await this.canchaRepo.remove(cancha);
    borrarImagen(imagen);
  }
}
