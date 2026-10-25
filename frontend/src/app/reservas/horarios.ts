export const HORA_APERTURA_RESERVAS = 8 * 60;
export const HORA_CIERRE_RESERVAS = 20 * 60;
export const DURACION_MAXIMA_RESERVAS = 4 * 60;

export type OpcionHorario = {
  inicio: string;
  fin: string;
  duracionMinutos: number;
};

type DisponibilidadHorarios = {
  horarios: Array<{
    horaInicio: string;
    horaFin: string;
    activo?: boolean;
  }>;
  reservasOcupadas: Array<{
    horaInicio: string;
    horaFin: string;
  }>;
} | null;

function minutosDe(hora: string): number {
  const [horas, minutos] = hora.split(":").map(Number);
  return (horas || 0) * 60 + (minutos || 0);
}

function horaDe(minutos: number): string {
  return `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
}

export function construirOpcionesHorario(
  disponibilidad: DisponibilidadHorarios,
  fecha: string,
  hoy: string,
  ahora: number,
): OpcionHorario[] {
  if (!disponibilidad) return [];
  const opciones: OpcionHorario[] = [];
  for (let inicio = HORA_APERTURA_RESERVAS; inicio + 60 <= HORA_CIERRE_RESERVAS; inicio += 60) {
    if (fecha === hoy && inicio <= ahora) continue;
    for (
      let fin = inicio + 60;
      fin <= Math.min(inicio + DURACION_MAXIMA_RESERVAS, HORA_CIERRE_RESERVAS);
      fin += 60
    ) {
      const dentroDeHorario = disponibilidad.horarios.some((horario) => {
        if (horario.activo === false) return false;
        return inicio >= minutosDe(horario.horaInicio) && fin <= minutosDe(horario.horaFin);
      });
      if (!dentroDeHorario) continue;
      const ocupado = disponibilidad.reservasOcupadas.some(
        (reserva) => inicio < minutosDe(reserva.horaFin) && fin > minutosDe(reserva.horaInicio),
      );
      if (ocupado) continue;
      opciones.push({
        inicio: horaDe(inicio),
        fin: horaDe(fin),
        duracionMinutos: fin - inicio,
      });
    }
  }
  return opciones;
}

export function etiquetaDuracion(minutos: number): string {
  const horas = minutos / 60;
  return `${horas} ${horas === 1 ? "hora" : "horas"}`;
}
