export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';

type ApiRecord = Record<string, unknown>;

export type CanchaApi = {
  cod_cancha: number;
  nombre: string;
  tipo: string;
  superficie: string;
  precio_hora: number;
  cubierta: string;
  estado: string;
};

export type HorarioApi = {
  cod_horario: number;
  hora_inicio: string;
  hora_fin: string;
};

export type ReservaPagoApi = {
  id_reserva: number;
  fecha_reserva?: string;
  fecha_limite_pago?: string | null;
  estado?: string;
  detalles?: Array<{ subtotal?: string | number; cancha?: { nombreCancha?: string } }>;
};

export type PagoApi = {
  id_pago: number;
  monto?: string | number;
  metodo?: string;
  estado?: string;
  fechaPago?: string;
  referenciaPago?: string;
  motivoRevision?: string | null;
  comprobante?: { id_comprobante?: number; codigoUnico?: string; fechaEmision?: string } | null;
  reserva?: {
    id_reserva?: number;
    fecha_reserva?: string;
    detalles?: Array<{ hora_inicio?: string; hora_fin?: string; subtotal?: string | number; cancha?: { nombreCancha?: string } }>;
  };
};

export type AuthUser = {
  id?: string;
  nombres?: string;
  apellido_paterno?: string;
  apellido_materno?: string;
  fecha_nacimiento?: string;
  correo?: string;
  celular?: string;
  rol?: string;
  estado?: string;
};

type AuthResponse = {
  token: string;
  usuario: AuthUser;
};

type CanchaForm = {
  nombre: string;
  tipo: string;
  superficie: string;
  precio_hora: string | number;
  cubierta?: string;
  estado: string;
};

function estadoCancha(estado: string): string {
  const valores: Record<string, string> = {
    disponible: 'Disponible',
    mantenimiento: 'Mantenimiento',
    inactiva: 'Inactiva',
  };
  return valores[estado.toLowerCase()] ?? estado;
}

function cuerpoCancha(data: CanchaForm, incluirEstado = true) {
  return {
    nombreCancha: data.nombre,
    tipoCancha: data.tipo,
    tipoSuelo: data.superficie,
    precioHora: Number(data.precio_hora),
    cubierta: data.cubierta ?? 'NO',
    ...(incluirEstado ? { estado: estadoCancha(data.estado) } : {}),
  };
}

async function comprobar(respuesta: Response, mensaje: string): Promise<unknown> {
  if (!respuesta.ok) {
    const detalle = await respuesta.text().catch(() => '');
    let mensajeAmigable = detalle || mensaje;
    if (detalle) {
      try {
        const cuerpo = JSON.parse(detalle) as { message?: unknown };
        if (typeof cuerpo.message === 'string') {
          mensajeAmigable = cuerpo.message;
        } else if (
          Array.isArray(cuerpo.message) &&
          cuerpo.message.every((parte) => typeof parte === 'string')
        ) {
          mensajeAmigable = cuerpo.message.join(' · ');
        }
      } catch {
        // La respuesta no era JSON; se conserva el texto legible del servidor.
      }
    }
    throw new Error(mensajeAmigable);
  }
  if (respuesta.status === 204) return null;
  const texto = await respuesta.text();
  return texto ? JSON.parse(texto) as unknown : null;
}

async function solicitar<T = unknown>(url: string, opciones: RequestInit | undefined, mensaje: string): Promise<T> {
  try {
    return await comprobar(await fetch(url, opciones), mensaje) as T;
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(`${mensaje}. Verifica que el backend esté disponible.`);
    }
    throw error;
  }
}

function adaptarCancha(item: ApiRecord): CanchaApi {
  return {
    cod_cancha: Number(item.codCancha ?? item.cod_cancha ?? 0),
    nombre: String(item.nombreCancha ?? item.nombre ?? ''),
    tipo: String(item.tipoCancha ?? item.tipo ?? ''),
    superficie: String(item.tipoSuelo ?? item.superficie ?? item.ubicacion ?? ''),
    precio_hora: Number(item.precioHora ?? item.precio_hora ?? 0),
    cubierta: String(item.cubierta ?? 'NO'),
    estado: String(item.estado ?? '').toLowerCase(),
  };
}

function adaptarHorario(item: ApiRecord): HorarioApi {
  return {
    cod_horario: Number(item.codHorario ?? item.cod_horario ?? 0),
    hora_inicio: String(item.horaInicio ?? item.hora_inicio ?? ''),
    hora_fin: String(item.horaFinal ?? item.hora_fin ?? ''),
  };
}

function objectRows(data: unknown): ApiRecord[] {
  return Array.isArray(data)
    ? data.filter((item): item is ApiRecord => typeof item === 'object' && item !== null && !Array.isArray(item))
    : [];
}

function rows<T>(data: unknown): T[] {
  return Array.isArray(data) ? data as T[] : [];
}

export const CanchasService = {
  async getPublicas<T = CanchaApi>(): Promise<T[]> {
    const data = await solicitar<unknown>(`${API_URL}/public/canchas`, { cache: 'no-store' }, 'No se pudieron cargar las canchas disponibles');
    return objectRows(data).map(adaptarCancha) as T[];
  },
  async getAll<T = CanchaApi>(): Promise<T[]> {
    const data = await solicitar<unknown>(`${API_URL}/canchas`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudieron cargar las canchas');
    return objectRows(data).map(adaptarCancha) as T[];
  },
  async getDisponibles<T = CanchaApi>(): Promise<T[]> {
    const data = await solicitar<unknown>(`${API_URL}/canchas/disponibles`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudieron cargar las canchas disponibles');
    return objectRows(data).map(adaptarCancha) as T[];
  },
  async create(data: CanchaForm): Promise<CanchaApi> {
    const result = await solicitar<ApiRecord>(`${API_URL}/canchas`, tokenRequestOptions({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpoCancha(data)) }), 'No se pudo crear la cancha');
    return adaptarCancha(result);
  },
  async update(id: number, data: CanchaForm): Promise<CanchaApi> {
    const result = await solicitar<ApiRecord>(`${API_URL}/canchas/${id}`, tokenRequestOptions({ method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpoCancha(data, false)) }), 'No se pudo actualizar los datos de la cancha');
    return adaptarCancha(result);
  },
  async updateEstado(id: number, estado: string) {
    return solicitar(`${API_URL}/canchas/${id}/estado`, tokenRequestOptions({ method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado: estadoCancha(estado) }) }), 'No se pudo actualizar el estado de la cancha');
  },
  async delete(id: number) {
    return solicitar(`${API_URL}/canchas/${id}`, tokenRequestOptions({ method: 'DELETE' }), 'No se pudo eliminar la cancha');
  },
  async subirImagen(id: number, archivo: File): Promise<CanchaApi> {
    const formData = new FormData();
    formData.append('imagen', archivo);
    const result = await solicitar<ApiRecord>(`${API_URL}/canchas/${id}/imagen`, tokenRequestOptions({ method: 'POST', body: formData }), 'No se pudo subir la imagen de la cancha');
    return adaptarCancha(result);
  },
  async quitarImagen(id: number): Promise<CanchaApi> {
    const result = await solicitar<ApiRecord>(`${API_URL}/canchas/${id}/imagen`, tokenRequestOptions({ method: 'DELETE' }), 'No se pudo quitar la imagen de la cancha');
    return adaptarCancha(result);
  },
};

export const ReservasService = {
  async listar<T = ApiRecord>(mias = false): Promise<T[]> {
    const data = await solicitar<unknown>(`${API_URL}/reserva${mias ? '/mias' : ''}`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudieron cargar las reservas');
    return rows<T>(data);
  },
  async crear(data: { id_usuario: string; fecha_reserva: string; cod_cancha: number; hora_inicio: string; hora_fin: string }) {
    return solicitar(`${API_URL}/reserva`, tokenRequestOptions({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      id_usuario: data.id_usuario,
      fecha_reserva: `${data.fecha_reserva}T00:00:00.000Z`,
      detalles: [{ codCancha: data.cod_cancha, hora_inicio: data.hora_inicio, hora_fin: data.hora_fin }],
    }) }), 'No se pudo crear la reserva');
  },
  async cancelar(id: number) {
    return solicitar(`${API_URL}/reserva/${id}/cancelar`, tokenRequestOptions({ method: 'PATCH' }), 'No se pudo cancelar la reserva');
  },
};

export const PagosService = {
  async listar<T = ApiRecord>(): Promise<T[]> {
    const data = await solicitar<unknown>(`${API_URL}/pagos`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudieron cargar los pagos');
    return rows<T>(data);
  },
  async crear(data: { id_reserva: number; metodo: string }) {
    const { id_reserva, metodo } = data;
    const idempotencyKey = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    return solicitar<PagoApi>(`${API_URL}/pagos`, tokenRequestOptions({ method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey }, body: JSON.stringify({ id_reserva, metodo }) }), 'No se pudo registrar el pago');
  },
  async metodos(): Promise<string[]> {
    const data = await solicitar<unknown>(`${API_URL}/pagos/metodos`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudieron cargar los métodos de pago');
    return Array.isArray(data) ? data.filter((item): item is string => typeof item === 'string') : [];
  },
  async pendientes(): Promise<ReservaPagoApi[]> {
    const data = await solicitar<unknown>(`${API_URL}/pagos/pendientes`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudieron cargar las reservas pendientes');
    return rows<ReservaPagoApi>(data);
  },
  async saldo(): Promise<{ pendingBalance: number; pendingReservations: number }> {
    return solicitar(`${API_URL}/pagos/saldo`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudo cargar el saldo pendiente');
  },
  async historial(filters: { desde?: string; hasta?: string; estado?: string; metodo?: string; buscar?: string; ordenarPor?: string; direccion?: string; pagina?: number; limite?: number } = {}): Promise<{ items: PagoApi[]; total: number; pagina: number; limite: number; totalPaginas: number }> {
    const search = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) search.set(key, String(value)); });
    return solicitar(`${API_URL}/pagos/historial${search.size ? `?${search.toString()}` : ''}`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudo cargar el historial de pagos');
  },
  async comprobante(id: number): Promise<PagoApi> {
    return solicitar(`${API_URL}/pagos/${id}/comprobante`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudo cargar el comprobante');
  },
  async indicadores(filters: { desde?: string; hasta?: string; estado?: string; metodo?: string; buscar?: string } = {}): Promise<Array<{ estado: string; cantidad: number; monto: number }>> {
    const search = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) search.set(key, String(value)); });
    return solicitar(`${API_URL}/pagos/admin/indicadores${search.size ? `?${search.toString()}` : ''}`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudieron cargar los indicadores de pagos');
  },
  async conciliacion(): Promise<{ consistente: boolean; pagosAprobadosSinReservaConfirmada: unknown[]; reservasConfirmadasSinPagoAprobado: unknown[]; pagosPendientesSinResolver: unknown[] }> {
    return solicitar(`${API_URL}/pagos/admin/conciliacion`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudo realizar la conciliación');
  },
};

export const EventosService = {
  async listar<T = ApiRecord>(): Promise<T[]> {
    const data = await solicitar<unknown>(`${API_URL}/eventos`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudieron cargar los eventos');
    return rows<T>(data);
  },
  async obtener<T = ApiRecord>(id: number): Promise<T> {
    return solicitar<T>(`${API_URL}/eventos/${id}`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudo cargar el evento');
  },
  async crear(data: Record<string, unknown>) {
    return solicitar(`${API_URL}/eventos`, tokenRequestOptions({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }), 'No se pudo crear el evento');
  },
  async actualizar(id: number, data: Record<string, unknown>) {
    return solicitar(`${API_URL}/eventos/${id}`, tokenRequestOptions({ method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }), 'No se pudo actualizar el evento');
  },
  async resumen<T = ApiRecord>(desde?: string, hasta?: string): Promise<T> {
    const search = new URLSearchParams();
    if (desde) search.set('desde', desde);
    if (hasta) search.set('hasta', hasta);
    return solicitar<T>(`${API_URL}/eventos/resumen${search.size ? `?${search.toString()}` : ''}`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudo cargar el resumen de eventos');
  },
  async eliminar(id: number) {
    return solicitar(`${API_URL}/eventos/${id}`, tokenRequestOptions({ method: 'DELETE' }), 'No se pudo eliminar el evento');
  },
};

export const NotificacionesService = {
  async listar<T = ApiRecord>(): Promise<T[]> {
    const data = await solicitar<unknown>(`${API_URL}/notificaciones`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudieron cargar las notificaciones');
    return rows<T>(data);
  },
  async marcarLeida(id: number) {
    return solicitar(`${API_URL}/notificaciones/${id}/leida`, tokenRequestOptions({ method: 'PATCH' }), 'No se pudo actualizar la notificación');
  },
};

export const UsuariosService = {
  async listar<T = ApiRecord>(): Promise<T[]> {
    const data = await solicitar<unknown>(`${API_URL}/users`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudo cargar la gestión de usuarios');
    return rows<T>(data);
  },
  async crear(data: Record<string, unknown>) {
    return solicitar(`${API_URL}/users`, tokenRequestOptions({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }), 'No se pudo crear el usuario');
  },
  async actualizar(id: string, data: Record<string, unknown>) {
    return solicitar(`${API_URL}/users/${id}`, tokenRequestOptions({ method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }), 'No se pudo actualizar el usuario');
  },
  async cambiarRol(id: string, rol: string) {
    return solicitar(`${API_URL}/users/${id}/role`, tokenRequestOptions({ method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rol }) }), 'No se pudo actualizar el rol');
  },
  async cambiarEstado(id: string, estado: string) {
    return solicitar(`${API_URL}/users/${id}/status`, tokenRequestOptions({ method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado }) }), 'No se pudo actualizar el estado del usuario');
  },
  async eliminar(id: string) {
    return solicitar(`${API_URL}/users/${id}`, tokenRequestOptions({ method: 'DELETE' }), 'No se pudo eliminar el usuario');
  },

  /** RF07 — recupera un usuario eliminado lógicamente. */
  async recuperar(id: string) {
    return solicitar(`${API_URL}/users/${id}/restore`, tokenRequestOptions({ method: 'PATCH' }), 'No se pudo recuperar el usuario');
  },

  /** RF07 — lista usuarios eliminados lógicamente. */
  async listarEliminados<T = ApiRecord>(): Promise<T[]> {
    const data = await solicitar<unknown>(`${API_URL}/users/eliminados`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudieron cargar los usuarios eliminados');
    return rows<T>(data);
  },
  async directorioClientes<T = ApiRecord>(search = ''): Promise<T[]> {
    const query = search.trim() ? '?search=' + encodeURIComponent(search.trim()) : '';
    const data = await solicitar<unknown>(`${API_URL}/users/directory${query}`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudo cargar el directorio de clientes');
    return rows<T>(data);
  },
  async actualizarContactoCliente(id: string, data: Record<string, unknown>) {
    return solicitar(`${API_URL}/users/${id}/contacto`, tokenRequestOptions({ method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }), 'No se pudieron actualizar los datos del cliente');
  },
};

export const HorariosService = {
  async getAll<T = HorarioApi>(): Promise<T[]> {
    const data = await solicitar<unknown>(`${API_URL}/horarios`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudieron cargar los horarios');
    return objectRows(data).map(adaptarHorario) as T[];
  },
  async create(data: { hora_inicio: string; hora_fin: string }) {
    return solicitar(`${API_URL}/horarios`, tokenRequestOptions({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ horaInicio: data.hora_inicio, horaFinal: data.hora_fin }) }), 'No se pudo crear el horario');
  },
  async update(id: number, data: { hora_inicio: string; hora_fin: string }) {
    return solicitar(`${API_URL}/horarios/${id}`, tokenRequestOptions({ method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ horaInicio: data.hora_inicio, horaFinal: data.hora_fin }) }), 'No se pudo actualizar el horario');
  },
  async delete(id: number) {
    return solicitar(`${API_URL}/horarios/${id}`, tokenRequestOptions({ method: 'DELETE' }), 'No se pudo eliminar el horario');
  },
};

export const DisponibilidadService = {
  async listar<T = HorarioApi>(codCancha: number): Promise<T[]> {
    const data = await solicitar<unknown>(`${API_URL}/canchas/${codCancha}/horarios`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudo cargar la disponibilidad');
    return objectRows(data).map(adaptarHorario) as T[];
  },
  async asignar(codCancha: number, codHorario: number) {
    return solicitar(`${API_URL}/canchas/${codCancha}/horarios`, tokenRequestOptions({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codHorario }) }), 'No se pudo asignar la disponibilidad');
  },
  async quitar(codCancha: number, codHorario: number) {
    await solicitar(`${API_URL}/canchas/${codCancha}/horarios/${codHorario}`, tokenRequestOptions({ method: 'DELETE' }), 'No se pudo quitar la disponibilidad');
  },
};

function opcionesAnalitica(): RequestInit {
  const token = typeof window !== 'undefined'
    ? window.localStorage.getItem('access_token') ?? window.localStorage.getItem('token')
    : null;
  return token ? { headers: { Authorization: `Bearer ${token}` } } : {};
}

function parametrosAnalitica(desde: string, hasta: string) {
  return `?desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`;
}

export const AnalyticsService = {
  async dashboard<T = ApiRecord>(desde: string, hasta: string): Promise<T> {
    return solicitar<T>(`${API_URL}/analitica/dashboard${parametrosAnalitica(desde, hasta)}`, opcionesAnalitica(), 'No se pudo cargar el dashboard analítico');
  },
  async predictivos<T = ApiRecord>(desde: string, hasta: string): Promise<T> {
    return solicitar<T>(`${API_URL}/analitica/predictivos${parametrosAnalitica(desde, hasta)}`, opcionesAnalitica(), 'No se pudieron consultar los datos predictivos');
  },
  async reservas<T = ApiRecord>(desde: string, hasta: string): Promise<T> {
    return solicitar<T>(`${API_URL}/analitica/estadisticas/reservas${parametrosAnalitica(desde, hasta)}`, opcionesAnalitica(), 'No se pudieron cargar las estadísticas de reservas');
  },
  async pagos<T = ApiRecord>(desde: string, hasta: string): Promise<T> {
    return solicitar<T>(`${API_URL}/analitica/estadisticas/pagos${parametrosAnalitica(desde, hasta)}`, opcionesAnalitica(), 'No se pudieron cargar las estadísticas de pagos');
  },
  async clientes<T = ApiRecord>(desde: string, hasta: string): Promise<T> {
    return solicitar<T>(`${API_URL}/analitica/estadisticas/clientes${parametrosAnalitica(desde, hasta)}`, opcionesAnalitica(), 'No se pudieron cargar las estadísticas de clientes');
  },
  async graficosCanchas<T = ApiRecord>(desde: string, hasta: string): Promise<T> {
    return solicitar<T>(`${API_URL}/analitica/graficos/canchas${parametrosAnalitica(desde, hasta)}`, opcionesAnalitica(), 'No se pudieron cargar los gráficos de canchas');
  },
  async graficosReservas<T = ApiRecord>(desde: string, hasta: string): Promise<T> {
    return solicitar<T>(`${API_URL}/analitica/graficos/reservas${parametrosAnalitica(desde, hasta)}`, opcionesAnalitica(), 'No se pudieron cargar los gráficos de reservas');
  },
  async cambioPrecio() {
    return solicitar(`${API_URL}/analitica/indicadores/cambio-precio`, opcionesAnalitica(), 'No se pudo cargar el indicador de cambio de precio');
  },
};

function tokenRequestOptions(options: RequestInit = {}): RequestInit {
  const token = typeof window !== 'undefined'
    ? window.localStorage.getItem('access_token') ?? window.localStorage.getItem('token')
    : null;
  const headers = new Headers(options.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return { ...options, headers };
}

export const AuthService = {
  async login(correo: string, password: string): Promise<AuthResponse> {
    return solicitar<AuthResponse>(`${API_URL}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ correo, password }) }, 'No se pudo iniciar sesión');
  },
  async perfil(): Promise<AuthUser> {
    return solicitar<AuthUser>(`${API_URL}/auth/perfil`, tokenRequestOptions({ cache: 'no-store' }), 'No se pudo cargar tu perfil');
  },
  async actualizarPerfil(data: Record<string, unknown>): Promise<AuthUser> {
    return solicitar<AuthUser>(`${API_URL}/auth/perfil`, tokenRequestOptions({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }), 'No se pudo actualizar tu perfil');
  },
  async registro(data: Record<string, unknown>): Promise<{ message?: string }> {
    return solicitar<{ message?: string }>(`${API_URL}/auth/registro`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }, 'No se pudo crear la cuenta');
  },
  cerrarSesion() {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('access_token');
      window.localStorage.removeItem('token');
      window.localStorage.removeItem('usuario');
    }
  },
};

export const BackendService = {
  async get<T = unknown>(path: string, mensaje: string): Promise<T> {
    return solicitar<T>(`${API_URL}${path}`, tokenRequestOptions({ cache: 'no-store' }), mensaje);
  },
};
