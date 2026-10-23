# Integración del módulo de eventos (sistemacanchas → sistemacanchasx2)

**Objetivo:** Llevar únicamente las mejoras del área de **Eventos** desde la versión local sistemacanchas a la versión limpia de GitHub sistemacanchasx2, para poder commitear desde esta última.

**Fecha:** 2026-10-23
**Origen:** D:\Semestre_2_2026\Analisis y Diseño 2\sistemacanchas
**Destino:** D:\Semestre_2_2026\Analisis y Diseño 2\sistemacanchasx2

## 1) Archivos nuevos (crear)

| Ruta destino (x2) | Origen (sistemacanchas) | Descripción |
|---|---|---|
| ackend/src/evento/estado-evento.enum.ts | ackend/src/evento/estado-evento.enum.ts | Enum EstadoEvento (PROGRAMADO/EN_CURSO/FINALIZADO/CANCELADO) + TRANSICIONES_ESTADO_EVENTO. |
| ackend/src/evento/dto/evento-query.dto.ts | ackend/src/evento/dto/evento-query.dto.ts | DTO para filtros desde/hasta del resumen. |

## 2) Archivos a reemplazar/editar en x2

### Backend
| Ruta destino (x2) | Acción | Notas |
|---|---|---|
| ackend/src/evento/dto/create-evento.dto.ts | Reemplazar con el de sistemacanchas | Cambia estado de string a @IsEnum(EstadoEvento). Añadir import de IsEnum y EstadoEvento. |
| ackend/src/evento/entities/evento.entity.ts | Reemplazar con el de sistemacanchas | Tipar estado como EstadoEvento e importar el enum. |
| ackend/src/evento/evento.controller.ts | Reemplazar con el de sistemacanchas | Añadir Query, EventoQueryDto y ruta GET /eventos/resumen. |
| ackend/src/evento/evento.module.ts | Reemplazar con el de sistemacanchas | Añadir DetalleReserva al TypeOrmModule.forFeature([...]). (Necesario para validar reservas activas). |
| ackend/src/evento/evento.service.ts | Reemplazar con el de sistemacanchas + **parche** | Ver sección 3. |

### Frontend
| Ruta destino (x2) | Acción | Notas |
|---|---|---|
| rontend/src/app/eventos/page.tsx | Reemplazar con el de sistemacanchas | UI completa: CRUD con validaciones, transiciones de estado, calendario/resumen con gráficos por estado/tipo/cancha. |
| rontend/src/services/api.ts | Editar (NO reemplazar todo) | Añadir al objeto EventosService los métodos obtener, ctualizar, esumen. **NO** cambiar API_URL. Mantener http://localhost:3001/api tal como está en x2. |

## 3) Parche obligatorio para evento.service.ts (x2)

Al copiar la versión completa de sistemacanchas, **hay que re-aplicar estos dos guards** al inicio de create() para mantener la tolerancia a errores que tenía x2:

`	s
async create(dto: CreateEventoDto, administradorId: string) {
+  if (!administradorId) {
+    throw new BadRequestException('No se pudo identificar al administrador.');
+  }
+  if (!dto?.fecha_inicio || !dto?.fecha_fin || !dto?.hora_inicio || !dto?.hora_fin) {
+    throw new BadRequestException('El rango de fechas u horas del evento no es válido.');
+  }
  const fechaInicio = this.soloFecha(dto.fecha_inicio);
  ...
}
`

Sin esto, con DTOs incompletos puede lanzar 500 en lugar de 400.

## 4) Checklist de integración

- [ ] Copiar los 2 archivos nuevos al backend
- [ ] Reemplazar los 5 archivos backend del módulo eventos
- [ ] Reemplazar rontend/src/app/eventos/page.tsx
- [ ] Editar rontend/src/services/api.ts añadiendo obtener, ctualizar, esumen
- [ ] Aplicar el parche de guards a ackend/src/evento/evento.service.ts
- [ ] Verificar imports en controller/service/module
- [ ] Probar build: ackend (
pm run build), rontend (
pm run build)
- [ ] Probar endpoint protegido: GET /api/eventos/resumen con token de ADMIN/EMPLEADO
- [ ] Probar transiciones de estado inválidas → debe devolver 400
