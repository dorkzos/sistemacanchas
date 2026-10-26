export const HORA_APERTURA_RESERVAS = 8 * 60;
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

function bloquesContinuos(
  horarios: NonNullable<DisponibilidadHorarios>["horarios"],
): Array<{ inicio: number; fin: number }> {
  const ordenados = horarios
    .filter((horario) => horario.activo !== false)
    .map((horario) => ({
      inicio: minutosDe(horario.horaInicio),
      fin: minutosDe(horario.horaFin),
    }))
    .filter((horario) => Number.isFinite(horario.inicio) && Number.isFinite(horario.fin) && horario.fin > horario.inicio)
    .sort((a, b) => a.inicio - b.inicio);

  return ordenados.reduce<Array<{ inicio: number; fin: number }>>((bloques, horario) => {
    const ultimo = bloques[bloques.length - 1];
    if (ultimo && horario.inicio <= ultimo.fin) {
      ultimo.fin = Math.max(ultimo.fin, horario.fin);
    } else {
      bloques.push({ ...horario });
    }
    return bloques;
  }, []);
}

export function construirOpcionesHorario(
  disponibilidad: DisponibilidadHorarios,
  fecha: string,
  hoy: string,
  ahora: number,
): OpcionHorario[] {
  if (!disponibilidad) return [];
  const bloques = bloquesContinuos(disponibilidad.horarios);
  if (bloques.length === 0) return [];

  const opciones: OpcionHorario[] = [];
  for (const bloque of bloques) {
    const apertura = Math.max(HORA_APERTURA_RESERVAS, bloque.inicio);
    const cierre = Math.min(24 * 60, bloque.fin);
    for (let inicio = apertura; inicio + 60 <= cierre; inicio += 60) {
      if (fecha === hoy && inicio <= ahora) continue;
      for (let fin = inicio + 60; fin <= Math.min(inicio + DURACION_MAXIMA_RESERVAS, cierre); fin += 60) {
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
  }
  return opciones;
}

export function etiquetaDuracion(minutos: number): string {
  const horas = minutos / 60;
  return `${horas} ${horas === 1 ? "hora" : "horas"}`;
}
