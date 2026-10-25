$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$envFile = Join-Path $backend '.env'
$expectedTables = @('users', 'tipo_cancha', 'cancha', 'horario', 'disponibilidad', 'reserva', 'detalle_reserva', 'pago', 'comprobante', 'evento', 'evento_cancha', 'notificacion')

function Fail([string]$Message) {
  Write-Host "ERROR: $Message" -ForegroundColor Red
  exit 1
}

function Read-DotEnv([string]$Path) {
  $values = @{}
  foreach ($line in Get-Content -LiteralPath $Path) {
    if ($line -match '^\s*([^#=\s]+)\s*=\s*(.*)\s*$') {
      $key = $Matches[1]
      $value = $Matches[2].Trim()
      if ($value.Length -ge 2 -and (($value[0] -eq '"' -and $value[-1] -eq '"') -or ($value[0] -eq "'" -and $value[-1] -eq "'"))) {
        $value = $value.Substring(1, $value.Length - 2)
        if ($key -eq 'DB_PASSWORD') { $value = $value.Replace('\\', '\').Replace('\"', '"') }
      }
      $values[$key] = $value
    }
  }
  return $values
}

function Find-Program([string]$Name, [string[]]$Fallbacks) {
  $command = Get-Command $Name -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($command) { return $command.Source }
  foreach ($candidate in $Fallbacks) {
    if (Test-Path -LiteralPath $candidate) { return $candidate }
  }
  return $null
}

function Port-In-Use([int]$Port) {
  try {
    return [bool](Test-NetConnection -ComputerName '127.0.0.1' -Port $Port -InformationLevel Quiet -WarningAction SilentlyContinue)
  } catch {
    return $false
  }
}

function Test-HttpOk([string]$Url) {
  try {
    $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3
    return [int]$response.StatusCode -eq 200
  } catch {
    return $false
  }
}

function Test-HttpContains([string]$Url, [string]$ExpectedText) {
  try {
    $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3
    return ([int]$response.StatusCode -eq 200 -and $response.Content.Contains($ExpectedText))
  } catch {
    return $false
  }
}

function Wait-ForHttp([string]$Url, [string]$Name, $Process, [string]$ErrorLog) {
  for ($attempt = 0; $attempt -lt 60; $attempt++) {
    if (Test-HttpOk $Url) { return }
    if ($null -ne $Process -and $Process.HasExited) {
      Fail "$Name se cerro durante el arranque. Revisa el registro: $ErrorLog"
    }
    Start-Sleep -Seconds 1
  }
  Fail "$Name no respondio en 60 segundos. Revisa el registro: $ErrorLog"
}

Write-Host '=== Sistema de gestion de canchas deportivas ===' -ForegroundColor Green
Write-Host "Carpeta: $root"

$node = Find-Program 'node.exe' @('C:\Program Files\nodejs\node.exe')
$nodeVersion = if ($node) { (& $node --version | Out-String).Trim() } else { '' }
if ($nodeVersion -notmatch '^v24\.') {
  $runtimeRoot = Join-Path $root '.runtime'
  $localNodes = @()
  if (Test-Path -LiteralPath $runtimeRoot) {
    foreach ($directory in Get-ChildItem -LiteralPath $runtimeRoot -Directory -Filter 'node-v24.*-win-x64*') {
      $candidate = Join-Path $directory.FullName 'node.exe'
      if (Test-Path -LiteralPath $candidate) {
        $candidateVersion = (& $candidate --version | Out-String).Trim()
        if ($candidateVersion -match '^v(24\.\d+\.\d+)') {
          $localNodes += [pscustomobject]@{ Path = $candidate; Version = [version]$Matches[1] }
        }
      }
    }
  }
  $localNode = $localNodes | Sort-Object Version -Descending | Select-Object -First 1
  if ($localNode) {
    $node = $localNode.Path
    $nodeVersion = (& $node --version | Out-String).Trim()
  }
}
if (-not $node) { Fail 'No se encontro Node.js 24. Ejecuta instalar_dependencias.bat y vuelve a intentarlo.' }
if ($nodeVersion -notmatch '^v24\.') { Fail "Se requiere Node.js 24 LTS; se encontro $nodeVersion y no hay un runtime local valido. Ejecuta instalar_dependencias.bat." }
$nodeDirectory = Split-Path -Parent $node
$env:Path = $nodeDirectory + ';' + $env:Path

if (-not (Test-Path -LiteralPath $envFile)) {
  Fail 'No existe backend\.env. Ejecuta instalar_dependencias.bat para generar una configuracion local segura.'
}
$config = Read-DotEnv $envFile
$dbHost = if ($config['DB_HOST']) { $config['DB_HOST'] } else { 'localhost' }
$dbPort = if ($config['DB_PORT']) { $config['DB_PORT'] } else { '5432' }
$dbUser = if ($config['DB_USERNAME']) { $config['DB_USERNAME'] } else { 'postgres' }
$dbPassword = if ($null -ne $config['DB_PASSWORD']) { $config['DB_PASSWORD'] } else { '' }
$dbName = if ($config['DB_DATABASE']) { $config['DB_DATABASE'] } else { 'canchas_db' }
$apiPort = 3000
if ($config['PORT'] -and ($config['PORT'] -notmatch '^\d{1,5}$' -or [int]$config['PORT'] -lt 1 -or [int]$config['PORT'] -gt 65535)) {
  Fail 'El puerto PORT de backend\.env no es valido.'
}
if ($config['PORT'] -and $config['PORT'] -ne '3000') {
  Fail 'PORT debe mantenerse en 3000 para coincidir con la URL de la API compilada en el frontend.'
}
if ($dbPort -notmatch '^\d{1,5}$' -or [int]$dbPort -lt 1 -or [int]$dbPort -gt 65535) { Fail 'DB_PORT de backend\.env no es valido.' }
if ([string]::IsNullOrWhiteSpace($dbPassword)) { Fail 'DB_PASSWORD esta vacio en backend\.env.' }

$pgService = Get-Service -Name 'postgresql-x64-16' -ErrorAction SilentlyContinue
if (-not $pgService) { Fail 'No se encontro el servicio PostgreSQL 16. Ejecuta instalar_dependencias.bat.' }
if ($pgService.Status -ne 'Running') {
  Write-Host "Iniciando $($pgService.Name)..." -ForegroundColor Yellow
  try {
    Start-Service -Name $pgService.Name
    $pgService.WaitForStatus('Running', [TimeSpan]::FromSeconds(30))
  } catch {
    Fail "No se pudo iniciar PostgreSQL. Ejecuta iniciar_sistema.bat como Administrador. Detalle: $($_.Exception.Message)"
  }
}

$pgBin = 'C:\Program Files\PostgreSQL\16\bin'
$psql = Find-Program 'psql.exe' @((Join-Path $pgBin 'psql.exe'))
if (-not $psql) { Fail 'No se encontro psql.exe. Reinstala PostgreSQL 16 incluyendo Command Line Tools.' }

# El arranque solo consulta la base: nunca aplica esquema ni vuelve a cargar el seed.
$env:PGPASSWORD = $dbPassword
try {
  $dbArgs = @('-X', '-w', '-h', $dbHost, '-p', $dbPort, '-U', $dbUser)
  $probe = & $psql @dbArgs '-d' $dbName '-tAc' 'SELECT 1'
  if ($LASTEXITCODE -ne 0 -or ($probe | Out-String).Trim() -ne '1') {
    Fail 'No se pudo conectar a la base configurada. Revisa DB_HOST, DB_PORT, DB_USERNAME y DB_PASSWORD; para una instalacion nueva, ejecuta instalar_dependencias.bat.'
  }
  $tableOutput = & $psql @dbArgs '-d' $dbName '-tAc' "SELECT tablename FROM pg_tables WHERE schemaname = 'public'"
  if ($LASTEXITCODE -ne 0) { Fail 'No se pudo comprobar el esquema de la base. No se modificaron datos.' }
  $presentTables = @($tableOutput | ForEach-Object { $_.Trim() } | Where-Object { $_ })
  $missingTables = @($expectedTables | Where-Object { $_ -notin $presentTables })
  if ($missingTables.Count -gt 0) {
    Fail ('La base esta incompleta; faltan tablas: ' + ($missingTables -join ', ') + '. El arranque no altera el esquema ni los datos. Revisa la instalacion o restaura una copia valida.')
  }
  $deadlineColumn = & $psql @dbArgs '-d' $dbName '-tAc' "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reserva' AND column_name = 'fecha_limite_pago')"
  if ($LASTEXITCODE -ne 0 -or ($deadlineColumn | Out-String).Trim() -ne 't') {
    Fail 'La base requiere la migracion de vencimientos de pago. Ejecuta instalar_dependencias.bat para aplicar la migracion segura antes de iniciar.'
  }
  $usersDeletedAtColumn = & $psql @dbArgs '-d' $dbName '-tAc' "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'deleted_at')"
  if ($LASTEXITCODE -ne 0 -or ($usersDeletedAtColumn | Out-String).Trim() -ne 't') {
    Fail 'La base requiere la migracion de borrado logico de usuarios. Ejecuta instalar_dependencias.bat para aplicarla sin eliminar filas.'
  }
  $reservationWorkflowReady = & $psql @dbArgs '-d' $dbName '-tAc' "SELECT (EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reserva' AND column_name = 'codigo') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reserva' AND column_name = 'fecha') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'detalle_reserva' AND column_name = 'precio_hora') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'detalle_reserva' AND column_name = 'duracion_minutos') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'pago' AND column_name = 'comprobante') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'pago' AND column_name = 'created_at') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'horario' AND column_name = 'dia_semana') AND to_regclass('public.constancia_reserva') IS NOT NULL)"
  if ($LASTEXITCODE -ne 0 -or ($reservationWorkflowReady | Out-String).Trim() -ne 't') {
    Fail 'La base requiere la migracion del flujo de reservas, comprobantes y constancias. Ejecuta instalar_dependencias.bat para aplicarla sin eliminar filas.'
  }
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}

if (-not (Test-Path -LiteralPath (Join-Path $backend 'node_modules'))) { Fail 'Faltan dependencias del backend. Ejecuta instalar_dependencias.bat.' }
if (-not (Test-Path -LiteralPath (Join-Path $frontend 'node_modules'))) { Fail 'Faltan dependencias del frontend. Ejecuta instalar_dependencias.bat.' }
$backendEntry = Join-Path $backend 'dist\main.js'
$frontendCli = Join-Path $frontend 'node_modules\next\dist\bin\next'
if (-not (Test-Path -LiteralPath $backendEntry)) { Fail 'No se encontro backend\dist\main.js. Ejecuta instalar_dependencias.bat para compilar el sistema.' }
if (-not (Test-Path -LiteralPath (Join-Path $frontend '.next\BUILD_ID')) -or -not (Test-Path -LiteralPath $frontendCli)) {
  Fail 'No se encontro la compilacion de produccion del frontend. Ejecuta instalar_dependencias.bat para compilarlo.'
}

$frontendPort = 3001
$apiUrl = "http://127.0.0.1:$apiPort/api"
$frontendUrl = "http://127.0.0.1:$frontendPort/login"
$logs = Join-Path $root 'logs'
if (-not (Test-Path -LiteralPath $logs)) { New-Item -ItemType Directory -Path $logs | Out-Null }
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$apiOut = Join-Path $logs "api-$stamp.out.log"
$apiErr = Join-Path $logs "api-$stamp.err.log"
$webOut = Join-Path $logs "frontend-$stamp.out.log"
$webErr = Join-Path $logs "frontend-$stamp.err.log"
$apiProcess = $null
$webProcess = $null

if (Port-In-Use $apiPort) {
  if (-not (Test-HttpOk $apiUrl)) { Fail "El puerto API $apiPort esta ocupado por un servicio que no responde como esta aplicacion. Cierra el servicio que ocupa el puerto y vuelve a ejecutar este archivo." }
  Write-Host "API verificada en $apiUrl. Se reutiliza el proceso existente." -ForegroundColor DarkYellow
} else {
  Write-Host "Iniciando API de produccion en el puerto $apiPort..."
  $apiProcess = Start-Process -FilePath $node -ArgumentList 'dist/main.js' -WorkingDirectory $backend -WindowStyle Hidden -PassThru -RedirectStandardOutput $apiOut -RedirectStandardError $apiErr
}
Wait-ForHttp $apiUrl 'La API' $apiProcess $apiErr
if (-not (Test-HttpContains $apiUrl 'Hello World!')) { Fail "El puerto API $apiPort responde, pero no parece ser la API de este sistema. No se abrira la aplicacion." }

if (Port-In-Use $frontendPort) {
  if (-not (Test-HttpOk $frontendUrl)) { Fail "El puerto frontend $frontendPort esta ocupado por un servicio que no responde como esta aplicacion. Cierra ese servicio antes de continuar." }
  Write-Host "Frontend verificado en http://127.0.0.1:$frontendPort. Se reutiliza el proceso existente." -ForegroundColor DarkYellow
} else {
  Write-Host "Iniciando frontend de produccion en el puerto $frontendPort..."
  $frontendArguments = '"' + $frontendCli + '" start --port ' + $frontendPort
  $webProcess = Start-Process -FilePath $node -ArgumentList $frontendArguments -WorkingDirectory $frontend -WindowStyle Hidden -PassThru -RedirectStandardOutput $webOut -RedirectStandardError $webErr
}
Wait-ForHttp $frontendUrl 'El frontend' $webProcess $webErr
if (-not (Test-HttpContains $frontendUrl 'Iniciar sesión')) { Fail 'El frontend responde, pero no se encontro la pantalla de inicio de sesion esperada.' }

Write-Host "API lista: $apiUrl" -ForegroundColor Green
Write-Host "Aplicacion lista: http://127.0.0.1:$frontendPort/" -ForegroundColor Green
Write-Host "Registros de ejecucion: $logs"
Start-Process "http://127.0.0.1:$frontendPort/"
