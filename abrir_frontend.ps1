$ErrorActionPreference = 'Stop'
$projectRoot = [System.IO.Path]::GetFullPath($PSScriptRoot)
$frontend = Join-Path $projectRoot 'frontend'
$runtimeRoot = Join-Path $projectRoot '.runtime'
function Find-Node24 {
  if (Test-Path -LiteralPath $runtimeRoot) {
    foreach ($directory in (Get-ChildItem -LiteralPath $runtimeRoot -Directory -Filter 'node-v24.*-win-x64*' | Sort-Object Name -Descending)) {
      $candidate = Join-Path $directory.FullName 'node.exe'
      if (Test-Path -LiteralPath $candidate) {
        $version = (& $candidate --version | Out-String).Trim()
        if ($version -match '^v24\.') { return $candidate }
      }
    }
  }
  $installedNode = Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($installedNode) {
    $version = (& $installedNode.Source --version | Out-String).Trim()
    if ($version -match '^v24\.') { return $installedNode.Source }
  }
  throw 'No encontre Node.js 24. Ejecuta instalar_dependencias.bat primero.'
}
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
$node = Find-Node24
$nextCli = Join-Path $frontend 'node_modules\next\dist\bin\next'
if (-not (Test-Path -LiteralPath $nextCli)) { throw 'Faltan dependencias del frontend. Ejecuta instalar_dependencias.bat primero.' }
if (Test-TcpPort 3001) { throw 'El puerto 3001 ya esta ocupado. Ejecuta liberar_puertos.ps1 y vuelve a intentarlo.' }
$apiUrl = 'http://127.0.0.1:3000/api'
$apiReady = $false
for ($attempt = 0; $attempt -lt 30; $attempt++) {
  try {
    $response = Invoke-WebRequest -Uri "$apiUrl/" -UseBasicParsing -TimeoutSec 2
    if ([int]$response.StatusCode -eq 200) { $apiReady = $true; break }
  } catch {}
  Start-Sleep -Seconds 1
}
if (-not $apiReady) { throw 'La API no responde en el puerto 3000. Abre primero abrir_backend.ps1.' }
$env:Path = "$(Split-Path -Parent $node);$env:Path"
$env:NEXT_PUBLIC_API_URL = $apiUrl
Set-Location -LiteralPath $frontend
Write-Host "Iniciando frontend con $(& $node --version) en http://127.0.0.1:3001" -ForegroundColor Green
Write-Host 'Deja esta ventana abierta; Ctrl+C detiene el frontend.'
& $node $nextCli dev --hostname 127.0.0.1 --port 3001
