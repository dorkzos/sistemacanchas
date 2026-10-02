$ErrorActionPreference = 'Stop'
$projectRoot = [System.IO.Path]::GetFullPath($PSScriptRoot)
$backend = Join-Path $projectRoot 'backend'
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
$envFile = Join-Path $backend '.env'
$node = Find-Node24
$nestCli = Join-Path $backend 'node_modules\@nestjs\cli\bin\nest.js'
if (-not (Test-Path -LiteralPath $envFile)) { throw 'Falta backend\.env. Ejecuta instalar_dependencias.bat primero.' }
if (-not (Test-Path -LiteralPath $nestCli)) { throw 'Faltan dependencias del backend. Ejecuta instalar_dependencias.bat primero.' }
if (Test-TcpPort 3000) { throw 'El puerto 3000 ya esta ocupado. Ejecuta liberar_puertos.ps1 y vuelve a intentarlo.' }
$env:Path = "$(Split-Path -Parent $node);$env:Path"
$env:PORT = '3000'
Set-Location -LiteralPath $backend
Write-Host "Iniciando backend con $(& $node --version) en http://127.0.0.1:3000/api" -ForegroundColor Green
Write-Host 'Deja esta ventana abierta; Ctrl+C detiene el backend.'
& $node $nestCli start --watch
