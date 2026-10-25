# Instalación en otra computadora Windows (sin Docker)

Esta guía instala y ejecuta el sistema integrado de gestión de canchas usando PostgreSQL instalado como servicio de Windows. No es necesario instalar Docker ni Docker Desktop.

## 1. Programas que deben instalarse

Instalar en este orden:

1. **Git for Windows**, si se va a clonar el proyecto.
2. **Node.js 24 LTS**, que incluye npm. El instalador usa la versión 24 ya instalada; si falta o Windows resuelve otra versión (por ejemplo, Node 26), descarga el runtime oficial x64 de Node 24, comprueba su SHA-256 contra la lista oficial de la misma versión y lo guarda bajo `.runtime` dentro del proyecto. Así no reemplaza la instalación global ni cambia el `PATH` permanente de Windows. Aunque Next.js 16 declara Node.js 20.9 como mínimo técnico, la entrega usa la rama 24, validada con builds y pruebas.
3. **PostgreSQL 16.x para Windows**. Durante la instalación:
   - conservar el puerto `5432`;
   - recordar la contraseña del usuario `postgres`;
   - instalar también `Command Line Tools` y, si se desea, pgAdmin 4.
4. **LibreOffice**, solo si también se va a generar o revisar el informe Word. No es necesario para ejecutar la aplicación web.

No instalar Docker para este procedimiento.

Fuentes oficiales: [ciclo de versiones y estado LTS de Node.js](https://nodejs.org/en/about/previous-releases) y [requisitos de Next.js 16](https://nextjs.org/docs/app/getting-started/installation).

### Preparación automática

Para una instalación nueva en Windows 10/11 de 64 bits, copia la carpeta completa `sistema-integrado`, conéctate a Internet y ejecuta `instalar_dependencias.bat`. Acepta el aviso de administrador de Windows. Si no hay un servicio PostgreSQL 16, WinGet instalará PostgreSQL y su asistente pedirá establecer la contraseña del usuario administrador de la base. Luego el instalador pedirá el nombre de ese usuario (Enter conserva `postgres`) y su contraseña en una entrada oculta. Node 24 se reutiliza si ya está instalado; en otro caso se descarga desde `nodejs.org`, se valida con SHA-256 y se mantiene aislado en `.runtime`. Finalmente, se descargan las dependencias fijadas en ambos `package-lock.json`, se compilan las aplicaciones y se prepara la base y la configuración local.

El instalador crea una contraseña aleatoria para una cuenta de base de datos de la aplicación y la guarda en `backend/.env`. El usuario administrador de PostgreSQL solo se usa para preparar la base; no se confunde con las cuentas de la aplicación. La instalación agrega las 34 cuentas originales de prueba y seis cuentas sintéticas, descritas en `USUARIOS_DEMO.txt`; el seed general de reservas y pagos solo se carga cuando se crea una base nueva. El registro del instalador se guarda en `%TEMP%`.

Si ya existe `backend/.env`, sus valores se conservan y el instalador prueba la conexión local y comprueba que estén las doce tablas esperadas. Si faltan columnas nuevas, solicita usuario y contraseña de un administrador de PostgreSQL en una entrada oculta y aplica solo las migraciones idempotentes necesarias: `002_payment_deadline.sql` agrega el vencimiento y su índice; `003_users_soft_delete.sql` habilita el borrado lógico de usuarios; `004_reservation_workflow.sql` agrega códigos públicos, fechas de negocio, totales, comprobantes, verificación y la constancia inmutable de reservas aceptadas. Las tres conservan las filas existentes. No vuelve a cargar el seed general y agrega de forma idempotente las cuentas internas de prueba y los teléfonos ficticios únicos de las seis cuentas sintéticas. Las reservas anteriores que no tienen vencimiento conservan ese dato como `NULL`; las reservas nuevas vencen 15 minutos después de su creación. Si la configuración copiada desde otra computadora no conecta, no la modifica ni ejecuta seeds: respáldala y renómbrala fuera de `backend` solo después de confirmar que la base de destino no contiene datos que debas conservar, y vuelve a ejecutar el BAT para preparar la configuración local. Si detecta tablas faltantes, un PostgreSQL distinto o el puerto 5432 ocupado por un servicio que no identifica, se detiene sin borrar datos. En caso de error, entrega el registro indicado y corrige esa condición antes de volver a ejecutarlo.

Este procedimiento requiere Internet para descargar Node 24 cuando no esté instalado, para WinGet cuando PostgreSQL 16 falte y para npm. LibreOffice no es requisito para ejecutar la aplicación. El envío real de correos requiere además configurar SMTP según la sección 4.

La preparación automática requiere que WinGet esté disponible solo si hace falta instalar PostgreSQL 16. Si no aparece `winget` en ese caso, instala o actualiza **App Installer** desde Microsoft Store y vuelve a ejecutar el BAT. El instalador siempre necesita Internet para Node 24 (si no existe en la PC) y para npm; no es un instalador sin conexión.

Comprobar las versiones en PowerShell:

```powershell
node --version
npm --version
git --version
psql --version
```

Si `psql` no aparece, agregar temporalmente la carpeta de PostgreSQL al `PATH`:

```powershell
$pgBin = 'C:\Program Files\PostgreSQL\16\bin'
$env:Path = "$pgBin;$env:Path"
psql --version
```

## 2. Copiar el proyecto

Extraer el ZIP de instalación más reciente, cuyo nombre incluye la fecha y versión de empaquetado, en una ruta local con permisos de escritura (por ejemplo, `C:\SistemaCanchas`). No se deben comprimir carpetas `.env`, `.runtime`, `node_modules` ni `.next`. El ZIP de instalación no contiene la base de datos ni credenciales PostgreSQL de la PC de origen; en un destino vacío prepara la base con cuentas internas de prueba.

Debe conservarse esta estructura mínima:

```text
sistema-integrado\
  backend\
    db\init\001_schema.sql
    db\migrations\002_payment_deadline.sql
    db\migrations\003_users_soft_delete.sql
    db\migrations\004_reservation_workflow.sql
    db\seed\001_demo_data.sql
    package.json
    package-lock.json
    .env.example
  frontend\
    package.json
    package-lock.json
```

No copiar `node_modules` ni `.next`; se regeneran localmente con `npm ci`.

Si utilizas el instalador automático, ejecútalo ahora y luego `iniciar_sistema.bat`; las secciones 3 a 5 describen la preparación manual y no son necesarias cuando el instalador termina correctamente.

## 3. Crear la base de datos PostgreSQL

Abrir PowerShell en la carpeta `sistema-integrado` y asegurarse de que el servicio esté iniciado:

```powershell
Get-Service 'postgresql*'
Start-Service 'postgresql-x64-16'
```

Si el nombre del servicio es diferente, iniciar desde `services.msc` el servicio de PostgreSQL 16.

Probar la conexión como `postgres`:

```powershell
psql -U postgres -h localhost -p 5432 -d postgres -c "SELECT version();"
```

Crear la base de datos. Si ya existe, se puede continuar con el siguiente paso:

```powershell
createdb -U postgres -h localhost -p 5432 canchas_db
```

Aplicar el esquema, los datos de demostración y, al final, todas las migraciones idempotentes:

```powershell
psql -U postgres -h localhost -p 5432 -d canchas_db -f .\backend\db\init\001_schema.sql
psql -U postgres -h localhost -p 5432 -d canchas_db -f .\backend\db\seed\001_demo_data.sql
psql -U postgres -h localhost -p 5432 -d canchas_db -f .\backend\db\migrations\002_payment_deadline.sql
psql -U postgres -h localhost -p 5432 -d canchas_db -f .\backend\db\migrations\003_users_soft_delete.sql
psql -U postgres -h localhost -p 5432 -d canchas_db -f .\backend\db\migrations\004_reservation_workflow.sql
```

El esquema crea las tablas y la extensión `pgcrypto`. La migración `004` debe ejecutarse después del seed para completar los datos heredados de demostración. El seed es únicamente para desarrollo y demostración; no debe cargarse en producción.

## 4. Configurar el backend

Crear el archivo de configuración:

```powershell
Copy-Item .\backend\.env.example .\backend\.env
notepad .\backend\.env
```

Dejarlo con esta estructura y sustituir los valores entre `<...>`:

```dotenv
PORT=3000
FRONTEND_URL=http://127.0.0.1:3001,http://localhost:3001
API_PREFIX=api
BUSINESS_TIMEZONE=America/La_Paz
MAX_UPLOAD_MB=5
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=<contraseña de PostgreSQL>
DB_DATABASE=canchas_db
DB_SYNCHRONIZE=false
DB_MIGRATIONS_RUN=false
JWT_SECRET=<cadena larga y privada>
JWT_EXPIRES_IN=1d
MOCK_PAYMENT_DEFAULT_RESULT=AUTO
MOCK_PAYMENT_APPROVAL_RATE=70
MOCK_PAYMENT_REJECTION_RATE=20
MOCK_PAYMENT_ERROR_RATE=10
```

Si en esta computadora se creó el usuario de PostgreSQL `admin` con contraseña `admin`, cambiar únicamente estas dos líneas antes de iniciar:

```dotenv
DB_USERNAME=admin
DB_PASSWORD=admin
```

La cuenta de aplicación `admin@canchas.local` es independiente del usuario de PostgreSQL. Para entrar a la interfaz se utiliza `admin@canchas.local` con contraseña `Demo1234!`.

No activar `DB_SYNCHRONIZE` en una base que contenga información importante. En esta entrega el esquema se aplica explícitamente con `001_schema.sql`.

Para correo real —registro, verificación y reenvío de verificación— agregar también `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASS`, `MAIL_FROM` y, si corresponde, `PUBLIC_API_URL`. Para validar localmente el sistema se pueden usar las cuentas de demostración ya verificadas y no se necesita SMTP.

## 5. Instalar dependencias

En una terminal:

```powershell
Set-Location .\backend
npm ci
npm run build
npm test -- --runInBand
```

En otra terminal:

```powershell
Set-Location ..\frontend
npm ci
npm run lint
npm run build
```

Debe usarse `npm ci` porque el proyecto incluye `package-lock.json` y así se instalan las versiones registradas.

El script del frontend compila la versión de producción con Webpack explícitamente; el instalador y el arranque usan esa compilación.

## 6. Ejecutar el sistema sin Docker

El flujo recomendado para una PC nueva es:

1. Ejecutar `instalar_dependencias.bat` una sola vez, con Internet y aceptar el permiso de administrador. Resolver cualquier mensaje de error antes de continuar.
2. Ejecutar `iniciar_sistema.bat` para iniciar la aplicación.

El lanzador inicia el servicio PostgreSQL 16 (`postgresql-x64-16`) si está detenido, valida la conexión y las doce tablas requeridas, inicia API y frontend compilados en modo producción, espera una respuesta HTTP de ambos y abre `http://127.0.0.1:3001/`. Normalmente basta con ejecutarlo con los permisos habituales porque PostgreSQL se instala como servicio de Windows. Si el servicio está detenido y Windows deniega el inicio, vuelve a ejecutar `iniciar_sistema.bat` como administrador o inicia PostgreSQL 16 desde Servicios. No instala paquetes, no modifica el esquema, no carga el seed y no toca registros existentes. Sus registros de ejecución quedan en `sistema-integrado\logs`.

La API queda fija en `http://127.0.0.1:3000/api` y la aplicación en `http://127.0.0.1:3001`. No cambies `PORT` en `backend\.env`: el frontend de producción se compila con la URL de API del puerto 3000. Si el puerto 3000 está ocupado por otro servicio, ciérralo antes de iniciar el sistema.

Los pagos usan un simulador de desarrollo, no una pasarela bancaria. Por defecto el resultado simulado tiene tasas configurables (70 % aprobado, 20 % rechazado y 10 % error); se puede fijar `MOCK_PAYMENT_DEFAULT_RESULT` a `APROBADO`, `RECHAZADO`, `ERROR` o `AUTO`. El sistema calcula el monto desde los detalles de la reserva, crea el comprobante solo al aprobar y permite imprimirlo o guardarlo como PDF desde el navegador. No se procesa dinero real.

Terminal 1, backend:

```powershell
Set-Location .\backend
npm run start:dev
```

La API quedará en `http://localhost:3000/api`.

Terminal 2, frontend:

```powershell
Set-Location .\frontend
npm run dev -- -p 3001
```

La interfaz quedará en `http://localhost:3001`. El parámetro `-p 3001` es importante porque el backend usa el puerto 3000.

## 7. Verificación mínima

Desde una tercera terminal:

```powershell
Invoke-WebRequest http://localhost:3000/api/
Invoke-WebRequest http://localhost:3001/login
```

Para probar el acceso de Administrador:

```powershell
$body = @{ correo = 'admin@canchas.local'; password = 'Demo1234!' } | ConvertTo-Json
Invoke-RestMethod -Method Post `
  -Uri http://localhost:3000/api/auth/login `
  -ContentType 'application/json' `
  -Body $body
```

Cuentas creadas por el seed:

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `admin@canchas.local` | `Demo1234!` |
| Administrador | `admin.analitica@canchas.local` | `Demo1234!` |
| Empleado | `empleado@canchas.local` | `Demo1234!` |
| Empleado | `empleado.demo2@canchas.local` | `Demo1234!` |
| Cliente | `cliente@canchas.local` | `Demo1234!` |
| Cliente | `cliente.demo2@canchas.local` | `Demo1234!` |

Estas seis cuentas son sintéticas y exclusivas para pruebas. El listado de las 34 cuentas originales está en `USUARIOS_DEMO.txt`; sus contraseñas no se muestran ni pueden recuperarse desde los hashes bcrypt conservados para compatibilidad.

La ruta `/analitica` requiere la cuenta de Administrador. Empleado y Cliente deben recibir una respuesta de autorización denegada al intentar acceder a ese módulo.

## 8. Problemas habituales

- **`psql` no se reconoce:** usar `C:\Program Files\PostgreSQL\16\bin` en el `PATH` de la terminal.
- **`database "canchas_db" does not exist`:** crearla con `createdb` y aplicar `001_schema.sql`.
- **Error de contraseña:** revisar `DB_PASSWORD` y la contraseña definida para `postgres`.
- **El frontend muestra error de conexión:** confirmar que el backend esté en el puerto 3000 y que el frontend se haya iniciado con `-p 3001`.
- **Error de compilación nativa de `bcrypt`:** instalar Visual Studio Build Tools con la carga “Desktop development with C++” y repetir `npm ci`.
- **La importación de usuarios detecta un conflicto de correo o celular:** detener la instalación y respaldar la base antes de revisar qué cuenta existente usa ese dato. El instalador no sustituye cuentas con otro identificador ni elimina información.

## 9. Prompt para pedirle a otra IA que lo instale

Copiar el siguiente texto después de entregar la carpeta `sistema-integrado`:

> Instala y ejecuta este proyecto en Windows sin Docker. Trabaja únicamente dentro de la carpeta `sistema-integrado`. Primero ejecuta `instalar_dependencias.bat` y sigue la guía `INSTALACION_PC_SIN_DOCKER.md`; luego ejecuta `iniciar_sistema.bat`. No borres ni reemplaces una base existente, no vuelvas a cargar el seed general sobre datos existentes y no copies credenciales PostgreSQL ni archivos `.env` de otra computadora. El instalador puede agregar las cuentas internas de prueba mediante sus seeds idempotentes. Verifica que la API responda en `/api`, que la portada cargue y que el inicio de sesión de demostración funcione. No instales ni uses Docker. Si algo falla, detente, muestra el error exacto y corrige solo después de explicar la causa.
