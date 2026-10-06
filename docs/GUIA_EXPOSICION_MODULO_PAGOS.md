# Guía de exposición del módulo de pagos

## 1. Objetivo de la demostración

Mostrar que el módulo permite a un cliente:

1. Consultar sus reservas pendientes y su saldo.
2. Seleccionar uno de los métodos QR, transferencia o tarjeta.
3. Procesar un pago mediante el simulador interno.
4. Confirmar la reserva cuando el pago es aprobado.
5. Registrar intentos rechazados o con error sin confirmar la reserva.
6. Consultar y filtrar el historial.
7. Visualizar e imprimir un comprobante.
8. Descargar el historial completo en PDF.

Duración sugerida: entre 6 y 8 minutos.

## 2. Credenciales para la exposición

Usar preferentemente una cuenta cliente de demostración:

- Correo: `cliente.demo2@canchas.local`
- Contraseña: `Demo1234!`
- Rol: `CLIENTE`

Cuenta alternativa:

- Correo: `cliente@canchas.local`
- Contraseña: `Demo1234!`

El administrador puede consultar todos los pagos, pero no puede iniciar un pago:

- Correo: `admin@canchas.local`
- Contraseña: `Demo1234!`

## 3. Preparación antes de la exposición

### 3.1 Configurar un resultado predecible

El sistema utiliza una pasarela simulada. Para evitar que la demostración dependa del resultado aleatorio, abrir el archivo `backend/.env` y cambiar:

```text
MOCK_PAYMENT_DEFAULT_RESULT=AUTO
```

por:

```text
MOCK_PAYMENT_DEFAULT_RESULT=APROBADO
```

Reiniciar el backend después de guardar. No se necesita recompilar porque es una variable de configuración.

Valores disponibles:

- `APROBADO`: demuestra confirmación y comprobante.
- `RECHAZADO`: demuestra rechazo y permite volver a intentar.
- `ERROR`: demuestra una falla de procesamiento.
- `AUTO`: usa probabilidades aproximadas de 70 % aprobado, 20 % rechazado y 10 % error.

Para la exposición principal utilizar `APROBADO`. Al finalizar se puede devolver el valor a `AUTO`.

### 3.2 Iniciar el sistema

Abrir PowerShell como usuario normal. En la primera ventana:

```powershell
cd C:\Users\ELIAS\Desktop\Analisis2\sistemacanchas\backend
npm run start:prod
```

En una segunda ventana:

```powershell
cd C:\Users\ELIAS\Desktop\Analisis2\sistemacanchas\frontend
npm run start -- --port 3001
```

Abrir en el navegador:

```text
http://127.0.0.1:3001
```

Verificar antes de entrar al aula:

- La pantalla de inicio de sesión abre correctamente.
- Se puede iniciar sesión con la cuenta cliente.
- Existe por lo menos una cancha disponible.
- La carpeta de descargas del navegador es accesible.
- El navegador permite abrir el diálogo de impresión.
- La escala de pantalla permite ver completa la tabla de pagos.

## 4. Guion práctico de exposición

### Paso 1. Presentar el módulo

Decir:

> Nuestro módulo gestiona el ciclo completo del pago de una reserva. Permite consultar el saldo, seleccionar una reserva y un método, procesar un resultado, confirmar la reserva de forma transaccional, generar el comprobante y conservar el historial.

Explicar que los pagos son simulados y no representan transacciones bancarias reales.

### Paso 2. Iniciar sesión

1. Entrar con `cliente.demo2@canchas.local` y `Demo1234!`.
2. Mostrar que el portal presenta opciones según el rol.
3. Señalar las opciones “Mis reservas”, “Mis pagos” y “Notificaciones”.

Decir:

> La autenticación identifica al cliente. El backend utiliza ese usuario para impedir que consulte o pague reservas de otra persona.

### Paso 3. Crear una reserva pagable

1. Entrar en “Mis reservas”.
2. Elegir la fecha actual o una fecha futura.
3. Seleccionar una cancha.
4. Seleccionar una franja horaria disponible.
5. Presionar “Solicitar reserva”.
6. Mostrar la nueva reserva en estado `PENDIENTE`.

Decir:

> Al crear la reserva, el sistema establece un límite de pago de 15 minutos. Si el plazo vence sin un pago aprobado, la reserva se cancela cuando el sistema vuelve a comprobar sus pendientes.

Crear la reserva inmediatamente antes de mostrar el pago para evitar que venza durante la exposición.

### Paso 4. Mostrar saldo y métodos

1. Volver al portal y entrar en “Mis pagos”.
2. Mostrar “Saldo pendiente” y “Reservas pendientes”.
3. Abrir la lista de reservas y seleccionar la recién creada.
4. Abrir la lista de métodos.
5. Mostrar `QR`, `TRANSFERENCIA` y `TARJETA`.

Decir:

> El monto no es enviado libremente por el navegador. El backend lo vuelve a calcular utilizando los subtotales registrados en los detalles de la reserva, lo que evita alterar el monto desde el cliente.

También aclarar:

> En esta versión académica los tres métodos pasan por un simulador. No se solicitan datos bancarios reales.

### Paso 5. Procesar un pago aprobado

1. Seleccionar, por ejemplo, `QR`.
2. Presionar “Pagar reserva”.
3. Mostrar el mensaje de pago aprobado.
4. Señalar que la reserva quedó confirmada.
5. Mostrar que el intento aparece en el historial con estado `APROBADO`.

Decir:

> La aprobación se ejecuta dentro de una transacción. El sistema actualiza el pago, confirma la reserva y crea el comprobante como una sola operación. También bloquea pagos duplicados para una reserva que ya fue pagada.

### Paso 6. Mostrar el comprobante

1. Presionar “Ver comprobante” o “Ver / imprimir”.
2. Mostrar el código único, monto, método, referencia, fecha, número de reserva y detalle de cancha.
3. Presionar “Imprimir / guardar como PDF”.
4. Mostrar la vista previa de impresión y luego cancelarla si no es necesario guardar otro archivo.

Decir:

> El comprobante está disponible únicamente para pagos aprobados. Es una vista imprimible que el usuario puede guardar como PDF mediante el navegador.

### Paso 7. Mostrar historial y filtros

1. Volver a “Mis pagos”.
2. Seleccionar un intervalo en “Desde” y “Hasta”.
3. Elegir `APROBADO` en el filtro de estado.
4. Presionar “Filtrar historial”.
5. Mostrar las columnas: pago, reserva, monto, método, estado, fecha y comprobante.

Decir:

> El historial está aislado por usuario para los clientes. Además de las fechas, se puede filtrar por pagos pendientes, aprobados, rechazados o con error.

### Paso 8. Descargar el historial en PDF

1. Mantener los filtros que se quieran demostrar.
2. Presionar “Descargar historial PDF”.
3. Abrir el archivo `historial-pagos-AAAA-MM-DD.pdf` desde las descargas.
4. Mostrar encabezado, filtros aplicados y todos los registros encontrados.

Decir:

> La descarga consulta todas las páginas del historial que coinciden con los filtros, no solamente las filas visibles en la primera página.

### Paso 9. Mostrar saldo igual a cero

Si la cuenta ya no tiene otras reservas pendientes, volver a la parte superior y mostrar:

- `Bs. 0.00`.
- Cero reservas pendientes.
- El mensaje “No tienes saldo pendiente”.

Si todavía existen otras reservas pendientes, no afirmar que el saldo está en cero. Se puede cancelar esas reservas previamente o utilizar una cuenta cliente limpia.

## 5. Demostración opcional de pago rechazado

Realizarla solo si hay tiempo:

1. Crear una segunda reserva.
2. Cambiar en `backend/.env` el valor a `MOCK_PAYMENT_DEFAULT_RESULT=RECHAZADO`.
3. Reiniciar únicamente el backend.
4. Entrar en “Mis pagos” y pagar la segunda reserva.
5. Mostrar que el intento queda como `RECHAZADO`.
6. Mostrar que la reserva sigue pendiente y no tiene comprobante.
7. Mostrar la notificación interna de rechazo.

Para continuar con una aprobación, cambiar nuevamente a `APROBADO`, reiniciar el backend y volver a intentar sobre la misma reserva antes de que venza.

Mensaje sugerido:

> Un rechazo no confirma ni cancela inmediatamente la reserva. El intento queda auditado en el historial y el cliente puede volver a pagar mientras permanezca dentro del plazo.

## 6. Aspectos técnicos que conviene mencionar

- Frontend: Next.js y React.
- Backend: NestJS con API REST.
- Base de datos: PostgreSQL.
- Autenticación: JWT y autorización por roles.
- Métodos disponibles: QR, transferencia y tarjeta.
- Estados del pago: `PENDIENTE`, `APROBADO`, `RECHAZADO` y `ERROR`.
- Estados relevantes de reserva: `PENDIENTE`, `CONFIRMADA` y `CANCELADO`.
- Una reserva admite varios intentos, pero no más de un pago aprobado.
- El monto se calcula en el servidor.
- La confirmación utiliza una transacción y bloqueo de escritura.
- El plazo actual de pago es de 15 minutos.
- Los resultados de la pasarela son simulados.
- Se crean notificaciones internas por aprobación, rechazo, error y vencimiento.

## 7. Preguntas probables del docente

### ¿Se conecta con un banco real?

No. Es un simulador académico diseñado detrás de una interfaz de pasarela. Esto permite sustituirlo posteriormente por una integración real sin cambiar el flujo principal del módulo.

### ¿Cómo evitan que el cliente cambie el monto?

El backend calcula el total desde los detalles almacenados de la reserva. El cliente solo envía el identificador de la reserva y el método seleccionado.

### ¿Qué pasa si se paga dos veces?

Antes de procesar se comprueba si ya existe un pago aprobado. Durante la aprobación también se vuelve a verificar dentro de una transacción con bloqueo.

### ¿Qué pasa si la reserva vence mientras la pasarela responde?

La transacción vuelve a validar el plazo. La reserva se cancela y el intento queda en `ERROR` para revisión, en lugar de confirmar una reserva vencida.

### ¿El PDF del historial se genera en el servidor?

No. Se genera en el navegador con los datos autorizados obtenidos desde la API. El comprobante individual también es una vista imprimible del navegador.

### ¿Quién puede pagar?

Solo un usuario con rol `CLIENTE`. Administradores y empleados pueden consultar pagos globales, pero no iniciar pagos en nombre de un cliente.

### ¿La cancelación por vencimiento se ejecuta sola exactamente al minuto 15?

No existe un proceso programado continuo. El vencimiento se comprueba cuando se consultan reservas pendientes o saldo y cuando se intenta pagar.

## 8. Solución rápida de problemas

### No abre la aplicación

Comprobar:

```text
http://127.0.0.1:3001
```

El backend debe estar en el puerto 3000 y el frontend en el 3001.

### No aparece una reserva para pagar

- Confirmar que se inició sesión como `CLIENTE`.
- Crear una reserva nueva.
- Confirmar que su estado sea `PENDIENTE`.
- Evitar esperar más de 15 minutos.
- Una reserva `CONFIRMADA` o `CANCELADO` ya no aparece como pagable.

### El pago sale rechazado durante la exposición

Confirmar que `MOCK_PAYMENT_DEFAULT_RESULT=APROBADO` y reiniciar el backend. El frontend no necesita reiniciarse por este cambio.

### No aparece el comprobante

El comprobante solo se crea para un pago `APROBADO`. Los estados `RECHAZADO`, `ERROR` y `PENDIENTE` no generan comprobante.

### El botón de PDF está deshabilitado

Debe existir al menos un pago en la tabla. Limpiar los filtros o generar un pago y volver a intentarlo.

### El filtro devuelve una lista vacía

Revisar las fechas y el estado. Presionar “Limpiar filtros” para volver al historial completo.

## 9. Cierre sugerido

> En conclusión, el módulo cubre el ciclo completo del pago dentro del sistema integrado: identifica las reservas del cliente, calcula el saldo de forma segura, procesa distintos resultados, protege la confirmación con una transacción, genera comprobantes, registra notificaciones y ofrece historial filtrable y exportable. La pasarela es simulada por tratarse de un proyecto académico, pero la arquitectura permite reemplazarla por un proveedor real.

## 10. Lista final de comprobación

- [ ] PostgreSQL está iniciado.
- [ ] Backend responde en el puerto 3000.
- [ ] Frontend responde en el puerto 3001.
- [ ] Se comprobó la cuenta cliente.
- [ ] El simulador está en `APROBADO`.
- [ ] Se puede crear una reserva nueva.
- [ ] Se ensayó el recorrido completo una vez.
- [ ] Se comprobó la descarga del PDF.
- [ ] El navegador puede imprimir el comprobante.
- [ ] No hay información sensible visible en otras pestañas.
- [ ] Se conoce el plan alternativo si una reserva vence.
