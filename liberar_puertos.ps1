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
  $belongsToProject = $processInfo.Name -ieq 'node.exe' -and
    $processInfo.CommandLine -and
    $processInfo.CommandLine.IndexOf($projectRoot, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
  if (-not $belongsToProject) {
    Write-Warning "PID $processId no se reconoce como proceso Node de esta carpeta; no se detuvo."
    continue
  }
  Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue
  Write-Host "Detenido Node del proyecto (PID $processId)." -ForegroundColor Yellow
}
Write-Host 'PostgreSQL (puerto 5432) no fue modificado.'
