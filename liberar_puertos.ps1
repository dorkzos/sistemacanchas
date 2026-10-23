$ErrorActionPreference = 'Continue'
$projectRoot = [System.IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\')
$ports = @(3000, 3001, 3002, 3003)

$listeners = @()
try {
  $listeners = @(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object { $_.LocalPort -in $ports })
} catch {
  Write-Warning 'No se pudieron consultar los puertos con Get-NetTCPConnection; se usara netstat.'
}
if ($listeners.Count -eq 0) {
  foreach ($line in (& netstat.exe -ano -p tcp)) {
    if ($line -match '^\s*TCP\s+\S+:(?<port>\d+)\s+\S+\s+LISTENING\s+(?<pid>\d+)\s*$' -and [int]$Matches.port -in $ports) {
      $listeners += [pscustomobject]@{ LocalPort = [int]$Matches.port; OwningProcess = [int]$Matches.pid }
    }
  }
}

# Comprobacion de socket cruda, sin HTTP: funciona igual con o sin elevacion y no
# depende del proxy del sistema (Invoke-WebRequest a 127.0.0.1 falla cuando el
# script se ejecuta como Administrador). Misma convencion que abrir_backend.ps1
# y abrir_frontend.ps1.
function Test-TcpPort([int]$Port) {
  $client = [System.Net.Sockets.TcpClient]::new()
  try {
    $task = $client.ConnectAsync('127.0.0.1', $Port)
    return $task.Wait(700) -and $client.Connected
  } catch {
    return $false
  } finally {
    $client.Dispose()
  }
}

$processIds = @($listeners | Select-Object -ExpandProperty OwningProcess -Unique)
if ($processIds.Count -eq 0) {
  Write-Host 'No hay procesos escuchando en los puertos del sistema (3000-3003).' -ForegroundColor Green
  exit 0
}
foreach ($processId in $processIds) {
  $processInfo = Get-CimInstance Win32_Process -Filter "ProcessId = $processId" -ErrorAction SilentlyContinue
  if (-not $processInfo) {
    Write-Warning "No pude identificar el proceso $processId; no lo detuve."
    continue
  }
  if ($processInfo.Name -ine 'node.exe') {
    Write-Warning "PID $processId no es Node.exe; no se detuvo."
    continue
  }
  $puertosDelProceso = @($listeners | Where-Object { $_.OwningProcess -eq $processId } | ForEach-Object { $_.LocalPort })
  $responde = $false
  foreach ($puerto in $puertosDelProceso) {
    if (Test-TcpPort $puerto) { $responde = $true; break }
  }
  $rutaCoincide = $processInfo.CommandLine -and
    $processInfo.CommandLine.IndexOf($projectRoot, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
  if (-not ($responde -or $rutaCoincide)) {
    Write-Warning "PID $processId no responde en los puertos del sistema ni apunta a esta carpeta; no se detuvo."
    continue
  }
  Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue
  Write-Host "Detenido Node del proyecto (PID $processId)." -ForegroundColor Yellow
}
Write-Host 'PostgreSQL (puerto 5432) no fue modificado.'
exit 0
