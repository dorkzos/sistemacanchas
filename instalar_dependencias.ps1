$ErrorActionPreference = 'Stop'

function Stop-Setup([string]$Message) {
  Write-Host "`nERROR: $Message" -ForegroundColor Red
  throw $Message
}

function Invoke-Checked([string]$Executable, [string[]]$Arguments) {
  & $Executable @Arguments
  if ($LASTEXITCODE -ne 0) {
    Stop-Setup "El comando termino con codigo ${LASTEXITCODE}: $Executable"
  }
}

function Get-Executable([string]$Name, [string[]]$Fallbacks) {
  $command = Get-Command $Name -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($command) { return $command.Source }
  foreach ($candidate in $Fallbacks) {
    if (Test-Path -LiteralPath $candidate) { return $candidate }
  }
  return $null
}

function ConvertTo-DotEnvValue([string]$Value) {
  if ($Value.Contains("`r") -or $Value.Contains("`n")) {
    Stop-Setup 'El valor de configuración contiene saltos de línea, que no son válidos.'
  }
  return '"' + $Value.Replace('\', '\\').Replace('"', '\"') + '"'
}

function Get-DotEnvValue([string]$Path, [string]$Name) {
  $pattern = '^\s*' + [regex]::Escape($Name) + '\s*=\s*(.*)$'
  foreach ($line in Get-Content -LiteralPath $Path) {
    if ($line -match $pattern) {
      $value = $Matches[1].Trim()
      if ($value.Length -ge 2 -and (($value[0] -eq '"' -and $value[-1] -eq '"') -or ($value[0] -eq "'" -and $value[-1] -eq "'"))) {
        $value = $value.Substring(1, $value.Length - 2)
        if ($line -match '^\s*DB_PASSWORD\s*=') {
          $value = $value.Replace('\\', '\').Replace('\"', '"')
        }
      }
      return $value
    }
  }
  return $null
}

function Get-PasswordText([string]$Prompt) {
  $secure = Read-Host $Prompt -AsSecureString
  $plain = [System.Net.NetworkCredential]::new('', $secure).Password
  if ([string]::IsNullOrWhiteSpace($plain)) {
    Stop-Setup 'La contraseña no puede estar vacía.'
  }
  return $plain
}

# PostgreSQL y los instaladores de Windows necesitan elevación administrativa.
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [Security.Principal.WindowsPrincipal]::new($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Host 'Windows solicitará permiso para instalar PostgreSQL y configurar el servicio.' -ForegroundColor Yellow
  $arguments = '-NoLogo -NoProfile -ExecutionPolicy Bypass -File "' + $PSCommandPath + '"'
  $child = Start-Process -FilePath 'powershell.exe' -ArgumentList $arguments -Verb RunAs -Wait -PassThru
  exit $child.ExitCode
}

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$schema = Join-Path $backend 'db\init\001_schema.sql'
$paymentDeadlineMigration = Join-Path $backend 'db\migrations\002_payment_deadline.sql'
$usersSoftDeleteMigration = Join-Path $backend 'db\migrations\003_users_soft_delete.sql'
$reservationWorkflowMigration = Join-Path $backend 'db\migrations\004_reservation_workflow.sql'
$seed = Join-Path $backend 'db\seed\001_demo_data.sql'
$additionalDemoUsers = Join-Path $backend 'db\seed\002_usuarios_demo_adicionales.sql'
$demoUserPhoneNormalization = Join-Path $backend 'db\seed\004_usuarios_demo_phone_numbers.sql'
$originalUsers = Join-Path $backend 'db\seed\003_usuarios_originales.sql'
$envFile = Join-Path $backend '.env'
$expectedTables = @('users', 'tipo_cancha', 'cancha', 'horario', 'disponibilidad', 'reserva', 'detalle_reserva', 'pago', 'comprobante', 'evento', 'evento_cancha', 'notificacion')
$logFile = Join-Path ([System.IO.Path]::GetTempPath()) ('canchas-instalacion-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.log')
Start-Transcript -LiteralPath $logFile -Force | Out-Null

try {
  Write-Host 'Preparacion del sistema de gestion de canchas (sin Docker)' -ForegroundColor Green
  Write-Host "Carpeta del sistema: $root"
  Write-Host 'Se necesita Internet para WinGet y para descargar los paquetes npm.' -ForegroundColor Yellow

  if (-not [Environment]::Is64BitOperatingSystem) {
    Stop-Setup 'Se requiere Windows de 64 bits.'
  }
  $os = Get-CimInstance Win32_OperatingSystem
  if ($os.ProductType -ne 1) {
    Stop-Setup 'Este instalador esta preparado para Windows 10/11 de escritorio, no para Windows Server.'
  }

  $node = Get-Executable 'node.exe' @('C:\Program Files\nodejs\node.exe')
  $nodeVersionText = if ($node) { (& $node --version | Out-String).Trim() } else { '' }
  if ($nodeVersionText -notmatch '^v24\.') {
    Write-Host "Se preparara Node.js 24 LTS aislado para este proyecto; la version global ($nodeVersionText) no se reemplazara." -ForegroundColor Yellow
    try {
      [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
      $releaseIndex = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -TimeoutSec 45
      $nodeRelease = $releaseIndex | Where-Object { $_.version -match '^v24\.' } | Select-Object -First 1
      if (-not $nodeRelease) { Stop-Setup 'El indice oficial no contiene una version disponible de Node.js 24.' }

      $nodeVersionText = $nodeRelease.version
      $nodeZipName = "node-$nodeVersionText-win-x64.zip"
      $releaseUrl = "https://nodejs.org/dist/$nodeVersionText"
      $checksums = (Invoke-WebRequest -Uri "$releaseUrl/SHASUMS256.txt" -UseBasicParsing -TimeoutSec 45).Content
      $expectedHash = $null
      foreach ($checksumLine in ($checksums -split "`r?`n")) {
        if ($checksumLine -match ('^([A-Fa-f0-9]{64})\s+\*?' + [regex]::Escape($nodeZipName) + '\s*$')) {
          $expectedHash = $Matches[1].ToUpperInvariant()
          break
        }
      }
      if (-not $expectedHash) { Stop-Setup "No se encontro el SHA-256 oficial de $nodeZipName." }

      $runtimeRoot = Join-Path $root '.runtime'
      $nodeFolderName = [IO.Path]::GetFileNameWithoutExtension($nodeZipName)
      $nodeDirectory = Join-Path $runtimeRoot $nodeFolderName
      $node = Join-Path $nodeDirectory 'node.exe'
      $npmLocal = Join-Path $nodeDirectory 'npm.cmd'
      $cachedVersion = if (Test-Path -LiteralPath $node) { (& $node --version | Out-String).Trim() } else { '' }

      if ($cachedVersion -ne $nodeVersionText -or -not (Test-Path -LiteralPath $npmLocal)) {
        if (-not (Test-Path -LiteralPath $runtimeRoot)) { New-Item -ItemType Directory -Path $runtimeRoot | Out-Null }
        $downloadRoot = Join-Path ([IO.Path]::GetTempPath()) ('canchas-node24-' + [guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $downloadRoot | Out-Null
        $archivePath = Join-Path $downloadRoot $nodeZipName
        $extractRoot = Join-Path $downloadRoot 'extract'
        New-Item -ItemType Directory -Path $extractRoot | Out-Null
        try {
          Invoke-WebRequest -Uri "$releaseUrl/$nodeZipName" -OutFile $archivePath -UseBasicParsing -TimeoutSec 180
          $actualHash = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToUpperInvariant()
          if ($actualHash -ne $expectedHash) { Stop-Setup 'El SHA-256 descargado no coincide con la suma publicada por Node.js; no se extraera el archivo.' }

          Expand-Archive -LiteralPath $archivePath -DestinationPath $extractRoot
          $extractedDirectory = Join-Path $extractRoot $nodeFolderName
          $extractedNode = Join-Path $extractedDirectory 'node.exe'
          $extractedNpm = Join-Path $extractedDirectory 'npm.cmd'
          if (-not (Test-Path -LiteralPath $extractedNode) -or -not (Test-Path -LiteralPath $extractedNpm)) {
            Stop-Setup 'El paquete oficial de Node.js no contiene node.exe y npm.cmd en la ruta esperada.'
          }

          if (Test-Path -LiteralPath $nodeDirectory) {
            $nodeDirectory = Join-Path $runtimeRoot ($nodeFolderName + '-' + [guid]::NewGuid().ToString('N'))
          }
          Move-Item -LiteralPath $extractedDirectory -Destination $nodeDirectory
          $node = Join-Path $nodeDirectory 'node.exe'
          $npmLocal = Join-Path $nodeDirectory 'npm.cmd'
          $cachedVersion = (& $node --version | Out-String).Trim()
          if ($cachedVersion -ne $nodeRelease.version) { Stop-Setup "El runtime local informa $cachedVersion; se esperaba $($nodeRelease.version)." }
        } finally {
          $tempRootFull = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\') + '\'
          $downloadRootFull = [IO.Path]::GetFullPath($downloadRoot).TrimEnd('\')
          if ($downloadRootFull.StartsWith($tempRootFull, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $downloadRootFull)) {
            Remove-Item -LiteralPath $downloadRootFull -Recurse -Force
          }
        }
      } else {
        Write-Host "Runtime local verificado: $cachedVersion"
      }

      $nodeVersionText = (& $node --version | Out-String).Trim()
    } catch {
      Stop-Setup "No se pudo preparar Node.js 24 desde el sitio oficial. Detalle: $($_.Exception.Message)"
    }
  }
  if ($nodeVersionText -notmatch '^v24\.') { Stop-Setup "Se requiere Node.js 24 LTS; se encontro $nodeVersionText." }
  $nodeDirectory = Split-Path -Parent $node
  $env:Path = $nodeDirectory + ';' + $env:Path
  Write-Host "Node.js activo para esta instalacion: $nodeVersionText"

  $npm = Get-Executable 'npm.cmd' @((Join-Path $nodeDirectory 'npm.cmd'))
  if (-not $npm) { Stop-Setup 'No se encontro npm.cmd junto a Node.js.' }

  $postgresService = Get-Service -Name 'postgresql-x64-16' -ErrorAction SilentlyContinue
  if (-not $postgresService) {
    $wingetCommand = Get-Command 'winget.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $wingetCommand) {
      Stop-Setup 'Falta WinGet (App Installer) para instalar PostgreSQL. Instala o actualiza App Installer desde Microsoft Store y vuelve a ejecutar este archivo.'
    }
    $winget = $wingetCommand.Source
    $otherPostgres = @(Get-Service -Name 'postgresql*' -ErrorAction SilentlyContinue)
    if ($otherPostgres.Count -gt 0) {
      Stop-Setup ('Se encontro otro servicio PostgreSQL (' + ($otherPostgres.Name -join ', ') + '). Se detuvo para evitar instalar otra version o cambiar una base existente sin diagnostico.')
    }
    $listener = Get-NetTCPConnection -LocalPort 5432 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($listener) {
      Stop-Setup 'El puerto 5432 ya esta ocupado por un proceso que no se identifico como el servicio PostgreSQL 16.'
    }
    Write-Host 'Instalando PostgreSQL 16. En el asistente conserva el puerto 5432, instala Command Line Tools y define una contrasena para postgres.' -ForegroundColor Yellow
    Invoke-Checked $winget @('install', '--id', 'PostgreSQL.PostgreSQL.16', '--exact', '--source', 'winget', '--interactive', '--accept-source-agreements', '--accept-package-agreements')
    $postgresService = Get-Service -Name 'postgresql-x64-16' -ErrorAction SilentlyContinue
    if (-not $postgresService) { Stop-Setup 'No se encontro el servicio postgresql-x64-16 despues del instalador. Revisa el asistente de PostgreSQL.' }
  } else {
    Write-Host "Servicio encontrado: $($postgresService.Name)"
  }

  if ($postgresService.Status -ne 'Running') {
    Write-Host 'Iniciando PostgreSQL 16...'
    Start-Service -Name $postgresService.Name
    $postgresService.WaitForStatus('Running', [TimeSpan]::FromSeconds(30))
  }

  $pgBin = 'C:\Program Files\PostgreSQL\16\bin'
  $psql = Get-Executable 'psql.exe' @((Join-Path $pgBin 'psql.exe'))
  $createdb = Get-Executable 'createdb.exe' @((Join-Path $pgBin 'createdb.exe'))
  if (-not $psql -or -not $createdb) {
    Stop-Setup 'No se encontraron psql.exe y createdb.exe. Vuelve a ejecutar el instalador PostgreSQL 16 e incluye Command Line Tools.'
  }

  Write-Host 'Instalando dependencias de backend y frontend con los archivos package-lock.json...'
  foreach ($project in @($backend, $frontend)) {
    if (-not (Test-Path -LiteralPath (Join-Path $project 'package-lock.json'))) {
      Stop-Setup "No existe package-lock.json en $project; no se pueden fijar las dependencias de esta entrega."
    }
    Push-Location $project
    try { Invoke-Checked $npm @('ci') } finally { Pop-Location }
  }

  Write-Host 'Compilando backend y frontend...'
  Push-Location $backend
  try { Invoke-Checked $npm @('run', 'build') } finally { Pop-Location }
  Push-Location $frontend
  try { Invoke-Checked $npm @('run', 'build') } finally { Pop-Location }

  if (Test-Path -LiteralPath $envFile) {
    Write-Host 'Ya existe backend\.env; se conservara la configuracion. Tras validar la base, se aplicaran de forma idempotente las cuentas internas de prueba.' -ForegroundColor Yellow
    $dbHost = Get-DotEnvValue $envFile 'DB_HOST'
    $dbPort = Get-DotEnvValue $envFile 'DB_PORT'
    $dbUser = Get-DotEnvValue $envFile 'DB_USERNAME'
    $dbPassword = Get-DotEnvValue $envFile 'DB_PASSWORD'
    $dbName = Get-DotEnvValue $envFile 'DB_DATABASE'
    if ([string]::IsNullOrWhiteSpace($dbHost) -or $dbHost -notin @('localhost', '127.0.0.1', '::1') -or
        [string]::IsNullOrWhiteSpace($dbPort) -or $dbPort -notmatch '^\d{1,5}$' -or [int]$dbPort -lt 1 -or [int]$dbPort -gt 65535 -or
        [string]::IsNullOrWhiteSpace($dbUser) -or [string]::IsNullOrWhiteSpace($dbPassword) -or [string]::IsNullOrWhiteSpace($dbName)) {
      Stop-Setup 'backend\.env no tiene una configuracion local de PostgreSQL completa. Se preservo sin cambios; revisala o respalda el archivo antes de preparar una instalacion nueva.'
    }
    $env:PGPASSWORD = $dbPassword
    try {
      $existingConnection = @('-X', '-w', '-h', $dbHost, '-p', $dbPort, '-U', $dbUser)
      $existingProbe = & $psql @existingConnection '-d' $dbName '-tAc' 'SELECT 1'
      if ($LASTEXITCODE -ne 0 -or ($existingProbe | Out-String).Trim() -ne '1') {
        Stop-Setup 'No se pudo conectar usando backend\.env. Se preservaron sus credenciales y no se modifico la base. Comprueba el puerto y la base local; si este paquete se copio de otra PC, respalda el .env copiado y vuelve a ejecutar para crear la configuracion de esta computadora.'
      }
      $existingTables = & $psql @existingConnection '-d' $dbName '-tAc' "SELECT tablename FROM pg_tables WHERE schemaname = 'public'"
      if ($LASTEXITCODE -ne 0) { Stop-Setup 'No se pudieron revisar las tablas de la base configurada; no se modifico.' }
      $existingTableNames = @($existingTables | ForEach-Object { $_.Trim() } | Where-Object { $_ })
      $missingExistingTables = @($expectedTables | Where-Object { $_ -notin $existingTableNames })
      if ($missingExistingTables.Count -gt 0) {
        Stop-Setup ('La base configurada no contiene todas las tablas esperadas (' + ($missingExistingTables -join ', ') + '). No se modificaron el .env ni la base.')
      }
      if (-not (Test-Path -LiteralPath $paymentDeadlineMigration)) {
        Stop-Setup 'Falta la migracion idempotente del vencimiento de pagos.'
      }
      if (-not (Test-Path -LiteralPath $usersSoftDeleteMigration)) {
        Stop-Setup 'Falta la migracion idempotente del borrado logico de usuarios.'
      }
      if (-not (Test-Path -LiteralPath $reservationWorkflowMigration)) {
        Stop-Setup 'Falta la migracion idempotente del flujo de reservas y comprobantes.'
      }
      $deadlineColumn = & $psql @existingConnection '-d' $dbName '-tAc' "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reserva' AND column_name = 'fecha_limite_pago')"
      if ($LASTEXITCODE -ne 0) { Stop-Setup 'No se pudo comprobar la version del esquema de pagos.' }
      $usersDeletedAtColumn = & $psql @existingConnection '-d' $dbName '-tAc' "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'deleted_at')"
      if ($LASTEXITCODE -ne 0) { Stop-Setup 'No se pudo comprobar la version del esquema de usuarios.' }
      $reservationWorkflowReady = & $psql @existingConnection '-d' $dbName '-tAc' "SELECT (EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reserva' AND column_name = 'codigo') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reserva' AND column_name = 'fecha') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'detalle_reserva' AND column_name = 'precio_hora') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'detalle_reserva' AND column_name = 'duracion_minutos') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'pago' AND column_name = 'comprobante') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'pago' AND column_name = 'created_at') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'cancha' AND column_name = 'descripcion') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'cancha' AND column_name = 'imagen_url') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'horario' AND column_name = 'dia_semana') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'horario' AND column_name = 'activo') AND to_regclass('public.constancia_reserva') IS NOT NULL)"
      if ($LASTEXITCODE -ne 0) { Stop-Setup 'No se pudo comprobar la version del esquema de reservas.' }
      $needsDeadlineMigration = ($deadlineColumn | Out-String).Trim() -ne 't'
      $needsUsersSoftDeleteMigration = ($usersDeletedAtColumn | Out-String).Trim() -ne 't'
      $needsReservationWorkflowMigration = ($reservationWorkflowReady | Out-String).Trim() -ne 't'
      if ($needsDeadlineMigration -or $needsUsersSoftDeleteMigration -or $needsReservationWorkflowMigration) {
        $migrationAdmin = Read-Host 'Usuario administrador de PostgreSQL para aplicar la migracion (Enter para postgres)'
        if ([string]::IsNullOrWhiteSpace($migrationAdmin)) { $migrationAdmin = 'postgres' }
        if ($migrationAdmin -notmatch '^[A-Za-z_][A-Za-z0-9_]*$') {
          Stop-Setup 'El nombre del usuario administrador solo puede contener letras ASCII, numeros y guion bajo, y no puede empezar con un numero.'
        }
        $migrationPassword = Get-PasswordText "Escribe la contrasena del usuario $migrationAdmin (entrada oculta)"
        $env:PGPASSWORD = $migrationPassword
        try {
          $migrationConnection = @('-X', '-w', '-h', $dbHost, '-p', $dbPort, '-U', $migrationAdmin)
          $adminProbe = & $psql @migrationConnection '-d' $dbName '-tAc' 'SELECT current_database()'
          if ($LASTEXITCODE -ne 0 -or ($adminProbe | Out-String).Trim() -ne $dbName) {
            Stop-Setup 'No se pudo verificar la cuenta administradora en la base configurada; la migracion no se aplico.'
          }
          if ($needsDeadlineMigration) {
            Invoke-Checked $psql ($migrationConnection + @('-v', 'ON_ERROR_STOP=1', '-d', $dbName, '-f', $paymentDeadlineMigration))
          }
          if ($needsUsersSoftDeleteMigration) {
            Invoke-Checked $psql ($migrationConnection + @('-v', 'ON_ERROR_STOP=1', '-d', $dbName, '-f', $usersSoftDeleteMigration))
          }
          if ($needsReservationWorkflowMigration) {
            Invoke-Checked $psql ($migrationConnection + @('-v', 'ON_ERROR_STOP=1', '-d', $dbName, '-f', $reservationWorkflowMigration))
          }
          $quotedAppUser = '"' + $dbUser.Replace('"', '""') + '"'
          $grantExistingAppSql = "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO $quotedAppUser; GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO $quotedAppUser;"
          Invoke-Checked $psql ($migrationConnection + @('-v', 'ON_ERROR_STOP=1', '-d', $dbName, '-c', $grantExistingAppSql))
        } finally {
          $env:PGPASSWORD = $dbPassword
        }
      }
      if (-not (Test-Path -LiteralPath $additionalDemoUsers)) {
        Stop-Setup 'Falta el archivo de cuentas adicionales de demostracion.'
      }
      if (-not (Test-Path -LiteralPath $demoUserPhoneNormalization)) {
        Stop-Setup 'Falta el archivo de normalizacion de telefonos de las cuentas sinteticas.'
      }
      if (-not (Test-Path -LiteralPath $originalUsers)) {
        Stop-Setup 'Falta el archivo de cuentas originales de prueba.'
      }
      Invoke-Checked $psql ($existingConnection + @('-v', 'ON_ERROR_STOP=1', '-d', $dbName, '-f', $additionalDemoUsers))
      Invoke-Checked $psql ($existingConnection + @('-v', 'ON_ERROR_STOP=1', '-d', $dbName, '-f', $demoUserPhoneNormalization))
      Invoke-Checked $psql ($existingConnection + @('-v', 'ON_ERROR_STOP=1', '-d', $dbName, '-f', $originalUsers))
    } finally {
      Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
    }
    Write-Host 'La configuracion existente conecta correctamente y contiene las tablas base requeridas. Se aplicaron las semillas de usuarios de prueba sin reemplazar las demas filas.' -ForegroundColor Green
  } else {
    if (-not (Test-Path -LiteralPath $schema) -or -not (Test-Path -LiteralPath $paymentDeadlineMigration) -or -not (Test-Path -LiteralPath $usersSoftDeleteMigration) -or -not (Test-Path -LiteralPath $reservationWorkflowMigration) -or -not (Test-Path -LiteralPath $seed) -or -not (Test-Path -LiteralPath $additionalDemoUsers) -or -not (Test-Path -LiteralPath $demoUserPhoneNormalization) -or -not (Test-Path -LiteralPath $originalUsers)) {
      Stop-Setup 'Faltan el esquema SQL o los datos de demostracion incluidos con el sistema.'
    }

    $dbAdminUser = Read-Host 'Usuario administrador de PostgreSQL (presiona Enter para usar postgres)'
    if ([string]::IsNullOrWhiteSpace($dbAdminUser)) { $dbAdminUser = 'postgres' }
    if ($dbAdminUser -notmatch '^[A-Za-z_][A-Za-z0-9_]*$') {
      Stop-Setup 'El nombre del usuario administrador solo puede contener letras ASCII, numeros y guion bajo, y no puede empezar con un numero.'
    }
    $dbAdminPassword = Get-PasswordText "Escribe la contrasena del usuario $dbAdminUser (entrada oculta)"
    $env:PGPASSWORD = $dbAdminPassword
    $connection = @('-X', '-w', '-h', '127.0.0.1', '-p', '5432', '-U', $dbAdminUser)
    try {
      $probe = & $psql @connection '-d' 'postgres' '-tAc' 'SELECT 1'
      if ($LASTEXITCODE -ne 0 -or ($probe | Out-String).Trim() -ne '1') {
        Stop-Setup 'PostgreSQL no acepto la contrasena indicada. Confirma la contrasena del usuario postgres y vuelve a ejecutar.'
      }

      $databaseExists = & $psql @connection '-d' 'postgres' '-tAc' "SELECT 1 FROM pg_database WHERE datname = 'canchas_db'"
      if ($LASTEXITCODE -ne 0) { Stop-Setup 'No se pudo consultar el catalogo de PostgreSQL.' }
      $createdDatabase = ($databaseExists | Out-String).Trim() -ne '1'
      if ($createdDatabase) {
        Write-Host 'Creando canchas_db y aplicando su esquema y datos de demostracion...'
        Invoke-Checked $createdb ($connection + @('canchas_db'))
        Invoke-Checked $psql ($connection + @('-v', 'ON_ERROR_STOP=1', '-d', 'canchas_db', '-f', $schema))
        Invoke-Checked $psql ($connection + @('-v', 'ON_ERROR_STOP=1', '-d', 'canchas_db', '-f', $seed))
      } else {
        Write-Host 'La base canchas_db ya existe; verificando las tablas base requeridas. No se volvera a cargar el seed general sobre datos existentes.'
        $tableQuery = "SELECT tablename FROM pg_tables WHERE schemaname = 'public'"
        $tableOutput = & $psql @connection '-d' 'canchas_db' '-tAc' $tableQuery
        if ($LASTEXITCODE -ne 0) { Stop-Setup 'No se pudo inspeccionar canchas_db.' }
        $presentTables = @($tableOutput | ForEach-Object { $_.Trim() } | Where-Object { $_ })
        $missingTables = @($expectedTables | Where-Object { $_ -notin $presentTables })
        if ($missingTables.Count -gt 0) {
          Stop-Setup ('La base existente parece incompleta. Faltan: ' + ($missingTables -join ', ') + '. No se modifico; respalda y revisa la migracion antes de continuar.')
        }
      }
      Invoke-Checked $psql ($connection + @('-v', 'ON_ERROR_STOP=1', '-d', 'canchas_db', '-f', $paymentDeadlineMigration))
      Invoke-Checked $psql ($connection + @('-v', 'ON_ERROR_STOP=1', '-d', 'canchas_db', '-f', $usersSoftDeleteMigration))
      Invoke-Checked $psql ($connection + @('-v', 'ON_ERROR_STOP=1', '-d', 'canchas_db', '-f', $reservationWorkflowMigration))
      Invoke-Checked $psql ($connection + @('-v', 'ON_ERROR_STOP=1', '-d', 'canchas_db', '-f', $additionalDemoUsers))
      Invoke-Checked $psql ($connection + @('-v', 'ON_ERROR_STOP=1', '-d', 'canchas_db', '-f', $demoUserPhoneNormalization))
      Invoke-Checked $psql ($connection + @('-v', 'ON_ERROR_STOP=1', '-d', 'canchas_db', '-f', $originalUsers))

      $randomBytes = New-Object byte[] 24
      $crypto = [System.Security.Cryptography.RandomNumberGenerator]::Create()
      try { $crypto.GetBytes($randomBytes) } finally { $crypto.Dispose() }
      $suffix = ([BitConverter]::ToString($randomBytes).Replace('-', '').ToLowerInvariant()).Substring(0, 12)
      $appRole = "canchas_app_$suffix"
      $appPassword = ([BitConverter]::ToString($randomBytes).Replace('-', '').ToLowerInvariant())
      $escapedPassword = $appPassword.Replace("'", "''")
      $grantSql = "CREATE ROLE $appRole LOGIN PASSWORD '$escapedPassword'; GRANT CONNECT ON DATABASE canchas_db TO $appRole; GRANT USAGE ON SCHEMA public TO $appRole; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO $appRole; GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO $appRole; ALTER DEFAULT PRIVILEGES FOR ROLE $dbAdminUser IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO $appRole; ALTER DEFAULT PRIVILEGES FOR ROLE $dbAdminUser IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO $appRole;"
      Invoke-Checked $psql ($connection + @('-v', 'ON_ERROR_STOP=1', '-d', 'canchas_db', '-c', $grantSql))

      $env:PGPASSWORD = $appPassword
      $appProbe = & $psql '-X' '-w' '-h' '127.0.0.1' '-p' '5432' '-U' $appRole '-d' 'canchas_db' '-tAc' 'SELECT 1'
      if ($LASTEXITCODE -ne 0 -or ($appProbe | Out-String).Trim() -ne '1') {
        Stop-Setup 'No se pudo validar la cuenta de base de datos de la aplicacion.'
      }

      $jwtBytes = New-Object byte[] 48
      $crypto = [System.Security.Cryptography.RandomNumberGenerator]::Create()
      try { $crypto.GetBytes($jwtBytes) } finally { $crypto.Dispose() }
      $jwtSecret = [BitConverter]::ToString($jwtBytes).Replace('-', '').ToLowerInvariant()
      $envText = @(
        'PORT=3000',
        'FRONTEND_URL=http://127.0.0.1:3001,http://localhost:3001',
        'API_PREFIX=api',
        'BUSINESS_TIMEZONE=America/La_Paz',
        'MAX_UPLOAD_MB=5',
        'DB_HOST=127.0.0.1',
        'DB_PORT=5432',
        ('DB_USERNAME=' + $appRole),
        ('DB_PASSWORD=' + (ConvertTo-DotEnvValue $appPassword)),
        'DB_DATABASE=canchas_db',
        'DB_SYNCHRONIZE=false',
        'DB_MIGRATIONS_RUN=false',
        ('JWT_SECRET=' + $jwtSecret),
        'JWT_EXPIRES_IN=1d',
        'MOCK_PAYMENT_DEFAULT_RESULT=AUTO',
        'MOCK_PAYMENT_APPROVAL_RATE=70',
        'MOCK_PAYMENT_REJECTION_RATE=20',
        'MOCK_PAYMENT_ERROR_RATE=10'
      ) -join "`r`n"
      [System.IO.File]::WriteAllText($envFile, $envText + "`r`n", [System.Text.UTF8Encoding]::new($false))
    } finally {
      Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
    }
  }

  Write-Host "`nInstalacion y compilacion completadas." -ForegroundColor Green
  Write-Host 'Para iniciar el sistema, ejecuta iniciar_sistema.bat.'
  Write-Host 'Direccion prevista: http://127.0.0.1:3001'
  Write-Host 'Cuenta de demostracion Administrador: admin@canchas.local / Demo1234!'
  Write-Host 'Cuentas Cliente y Empleado de demostracion: revisa INSTALACION_PC_SIN_DOCKER.md.'
  Write-Host "Registro de esta instalacion: $logFile"
} catch {
  Write-Host "`nNo se completaron todas las etapas: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host 'No se elimino ningun software ni se borro ninguna base de datos.' -ForegroundColor Yellow
  Write-Host "Registro para diagnostico: $logFile"
  exit 1
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
  Stop-Transcript | Out-Null
}
