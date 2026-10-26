# Sistema integrado de gestión de canchas deportivas

Integración de los módulos de usuarios, canchas, horarios, disponibilidad, reservas, pagos, eventos, reportes, notificaciones y analítica de datos.

## Arquitectura

- Backend: NestJS + TypeORM + API REST bajo `/api`.
- Base de datos: PostgreSQL 16.
- Frontend: Next.js + React, con la interfaz verde de gestión de canchas.
- Seguridad: JWT, Passport y autorización por roles `CLIENTE`, `EMPLEADO` y `ADMINISTRADOR`.

## Instalación y ejecución en Windows sin Docker

En una instalación nueva, extraer la carpeta `sistema-integrado` en una ruta local, conectarse a Internet y ejecutar `instalar_dependencias.bat`. El instalador usa Node.js 24 LTS si ya está disponible; de lo contrario, descarga el runtime oficial de Node 24 a `.runtime` y verifica su SHA-256, sin reemplazar ni modificar el Node global. Instala PostgreSQL 16 mediante WinGet solo cuando no encuentra ese servicio; después instala las dependencias bloqueadas, compila las aplicaciones y crea la configuración local. Para instalar PostgreSQL se requiere WinGet y permiso de administrador. Las instrucciones y recuperación de errores están en `INSTALACION_PC_SIN_DOCKER.md`.

Después, ejecutar `iniciar_sistema.bat`. Este valida la conexión, las doce tablas y las migraciones vigentes (vencimiento de pagos, borrado lógico de usuarios y flujo de reservas), inicia las versiones de producción, espera que la API y la página de inicio de sesión respondan y abre la portada del sistema. No vuelve a aplicar el esquema ni el seed. Los registros se guardan en `logs`.

El ZIP portable no incluye `backend/.env`, `node_modules`, compilaciones ni una copia de la base de datos de otra computadora. El instalador crea una base local con datos de demostración cuando no existe; si ya existe una base válida, aplica únicamente las migraciones idempotentes que falten (`002_payment_deadline.sql`, `003_users_soft_delete.sql` y `004_reservation_workflow.sql`), conserva las filas y el resto del esquema y agrega de forma idempotente solo las cuentas internas de prueba. Los datos reales requieren un respaldo y una restauración independientes.


### Ejecución manual (solo si no se usa el instalador)

Instalar y configurar PostgreSQL, aplicar el esquema y configurar `backend/.env` siguiendo la guía completa. Luego instalar dependencias y compilar backend y frontend.

Backend:

```text
cd backend
npm ci
npm run build
npm run start:dev
```

En otra terminal, levantar el frontend:

```text
cd frontend
npm ci
npm run dev -- -p 3001
```

La interfaz queda disponible en `http://127.0.0.1:3001` y consume `http://localhost:3000/api` por defecto. Se puede cambiar con `NEXT_PUBLIC_API_URL`.

### Arranque manual con los scripts PowerShell

Desde la carpeta `sistema-integrado`, abre una ventana de PowerShell para cada servicio:

```powershell
.\abrir_backend.ps1
```

```powershell
.\abrir_frontend.ps1
```

Los dos scripts usan Node.js 24, reservan los puertos 3000 (API) y 3001 (frontend), y mantienen la ventana abierta para mostrar errores. Si un puerto está ocupado, primero ejecuta `liberar_puertos.ps1`; este solo intenta detener procesos Node asociados a esta carpeta en los puertos 3000–3003 y no detiene PostgreSQL (5432). Si Windows bloquea la ejecución de scripts, inicia cada uno con `powershell -NoProfile -ExecutionPolicy Bypass -File .\abrir_backend.ps1` o `powershell -NoProfile -ExecutionPolicy Bypass -File .\abrir_frontend.ps1`.

## Módulos principales

- `/login` y `/registro`: autenticación y registro público de clientes.
- `/portal`: menú adaptado al rol autenticado.
- `/gestion-canchas`: canchas, horarios, disponibilidad y acceso a analítica.
- `/reservas`: solicitud, disponibilidad por fecha, cancelación y carga del comprobante para clientes; consulta para personal autorizado.
- `/pagos`: verificación manual de comprobantes para personal, selección de reservas pendientes, saldo, historial filtrable, simulación de pago y comprobante imprimible.
- `/gestion-canchas/disponibilidad`: franjas semanales por cancha para Administrador y Empleado.
- `/eventos`: alta y eliminación de eventos para Administrador y Empleado.
- `/reportes` y `/notificaciones`: consulta de reportes y avisos propios.
- `/analitica`: dashboard y consultas predictivas exclusivas del Administrador.

## Verificación

Desde `backend`:

```text
npm run build
npm test -- --runInBand
```

Desde `frontend`:

```text
npm run build
```

La base inicial se crea con `backend/db/init/001_schema.sql`; las migraciones `002_payment_deadline.sql`, `003_users_soft_delete.sql` y `004_reservation_workflow.sql` añaden, respectivamente, el vencimiento de pago, el borrado lógico y el flujo de reservas con comprobantes, verificación y constancia inmutable, sin reemplazar filas previas. El instalador verifica y aplica solo las que falten. El gateway de pagos es simulado y no procesa transacciones bancarias reales.

### Datos de demostración

El instalador aplica `backend/db/seed/001_demo_data.sql` únicamente al crear una base nueva. Luego ejecuta `002_usuarios_demo_adicionales.sql`, `004_usuarios_demo_phone_numbers.sql` y `003_usuarios_originales.sql`; esas operaciones son idempotentes, preservan las cuentas existentes y no vuelven a cargar reservas ni pagos. El seed 004 asigna números ficticios únicos a las seis cuentas sintéticas para que puedan coexistir con los teléfonos del repositorio de origen. En una base existente válida se agregan solo las cuentas de prueba y se normalizan esos seis registros sintéticos; nunca se vuelve a ejecutar el seed general.

- `admin@canchas.local` y `admin.analitica@canchas.local` — Administrador.
- `empleado@canchas.local` y `empleado.demo2@canchas.local` — Empleado.
- `cliente@canchas.local` y `cliente.demo2@canchas.local` — Cliente.

La lista de usuarios está en `USUARIOS_DEMO.txt`: incluye los 34 registros de prueba procedentes del repositorio original y seis cuentas sintéticas adicionales. Las seis cuentas sintéticas tienen una contraseña de demostración compartida documentada en ese archivo; las cuentas originales conservan únicamente sus hashes bcrypt en el seed y sus contraseñas no se pueden recuperar desde el hash.

`003_usuarios_originales.sql` incorpora los 34 usuarios leídos del dump original para pruebas internas. Conserva sus hashes bcrypt, pero excluye tokens temporales de verificación. `USUARIOS_DEMO.txt` muestra nombres, correos, roles y estados; no incluye hashes ni teléfonos. Estos archivos contienen datos internos y una contraseña compartida de prueba: mantener el repositorio privado y no publicarlos en GitHub público.

El archivo de seed es exclusivo para desarrollo y evidencias; debe retirarse o sustituirse por credenciales seguras antes de publicar el sistema.

## Documentos y evidencias

Los informes académicos y las capturas de revisión se distribuyen por separado; no forman parte del ZIP de ejecución y no son necesarios para instalar el sistema. La guía completa para instalar y ejecutar el proyecto en otra computadora Windows, sin Docker, está en `INSTALACION_PC_SIN_DOCKER.md`.
