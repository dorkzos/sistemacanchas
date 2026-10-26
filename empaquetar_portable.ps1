[CmdletBinding()]
param(
  [string]$OutputDirectory
)

$ErrorActionPreference = 'Stop'
$projectRoot = [System.IO.Path]::GetFullPath((Split-Path -Parent $MyInvocation.MyCommand.Path))
if ([string]::IsNullOrWhiteSpace($OutputDirectory)) {
  $OutputDirectory = Split-Path -Parent $projectRoot
}
$OutputDirectory = [System.IO.Path]::GetFullPath($OutputDirectory)
[System.IO.Directory]::CreateDirectory($OutputDirectory) | Out-Null

$dateTag = Get-Date -Format 'yyyy-MM-dd'
$baseName = "sistema-integrado_instalable_sin_docker_${dateTag}_v8"
$archivePath = Join-Path $OutputDirectory ($baseName + '.zip')
$checksumPath = Join-Path $OutputDirectory ($baseName + '.sha256')
if ((Test-Path -LiteralPath $archivePath) -or (Test-Path -LiteralPath $checksumPath)) {
  throw "Ya existe una entrega v8 en '$OutputDirectory'. Conserva esa versión y elige otra carpeta de salida."
}

$stageRoot = Join-Path ([System.IO.Path]::GetTempPath()) ('canchas-portable-' + [guid]::NewGuid().ToString('N'))
$payloadRoot = Join-Path $stageRoot 'sistema-integrado'
$requiredFiles = @(
  'backend\package-lock.json',
  'backend\db\migrations\002_payment_deadline.sql',
  'backend\db\migrations\003_users_soft_delete.sql',
  'backend\db\migrations\004_reservation_workflow.sql',
  'backend\db\seed\002_usuarios_demo_adicionales.sql',
  'backend\db\seed\003_usuarios_originales.sql',
  'backend\db\seed\004_usuarios_demo_phone_numbers.sql',
  'frontend\package-lock.json',
  'frontend\public\canchas\futbol.webp',
  'frontend\public\canchas\basquetbol.webp',
  'frontend\public\canchas\voleibol.webp',
  'instalar_dependencias.bat',
  'iniciar_sistema.bat',
  'liberar_puertos.ps1',
  'abrir_backend.ps1',
  'abrir_frontend.ps1',
  'USUARIOS_DEMO.txt'
)
$rootItems = @(
  'backend',
  'frontend',
  'README.md',
  'INSTALACION_PC_SIN_DOCKER.md',
  'USUARIOS_DEMO.txt',
  'instalar_dependencias.bat',
  'instalar_dependencias.ps1',
  'iniciar_sistema.bat',
  'iniciar_sistema.ps1',
  'liberar_puertos.ps1',
  'abrir_backend.ps1',
  'abrir_frontend.ps1',
  'empaquetar_portable.ps1'
)
$excludedDirectories = @('.git', '.next', '.runtime', 'coverage', 'dist', 'logs', 'node_modules', '.turbo')
$projectPrefix = $projectRoot.TrimEnd([char[]]@('\', '/')) + [System.IO.Path]::DirectorySeparatorChar

try {
  foreach ($required in $requiredFiles) {
    if (-not (Test-Path -LiteralPath (Join-Path $projectRoot $required) -PathType Leaf)) {
      throw "Falta un archivo necesario para la entrega: $required"
    }
  }

  [System.IO.Directory]::CreateDirectory($payloadRoot) | Out-Null
  foreach ($item in $rootItems) {
    $sourcePath = Join-Path $projectRoot $item
    if (-not (Test-Path -LiteralPath $sourcePath)) {
      throw "No se encontró el elemento requerido: $item"
    }

    if (Test-Path -LiteralPath $sourcePath -PathType Container) {
      $files = Get-ChildItem -LiteralPath $sourcePath -File -Recurse -Force
    } else {
      $files = @(Get-Item -LiteralPath $sourcePath -Force)
    }

    foreach ($file in $files) {
      $relativePath = $file.FullName.Substring($projectPrefix.Length)
      $segments = $relativePath -split '[\\/]'
      if (@($segments | Where-Object { $_ -in $excludedDirectories }).Count -gt 0) { continue }
      if ($file.Name -eq '.env' -or ($file.Name -like '.env.*' -and $file.Name -ne '.env.example')) { continue }
      if ($file.Name -match '\.(log|out|pid|tmp|lock|swp|swo|pem|key|pfx|p12|zip|rar|7z)$' -or $file.Name -eq 'tsconfig.tsbuildinfo') { continue }

      $destinationPath = Join-Path $payloadRoot $relativePath
      [System.IO.Directory]::CreateDirectory((Split-Path -Parent $destinationPath)) | Out-Null
      Copy-Item -LiteralPath $file.FullName -Destination $destinationPath
    }
  }

  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $candidateArchive = Join-Path $stageRoot ($baseName + '.zip')
  Compress-Archive -LiteralPath $payloadRoot -DestinationPath $candidateArchive -CompressionLevel Optimal
  $zip = [System.IO.Compression.ZipFile]::OpenRead($candidateArchive)
  try {
    $entryNames = @($zip.Entries | ForEach-Object { $_.FullName })
    $missing = @($requiredFiles | Where-Object { ('sistema-integrado/' + ($_ -replace '\\', '/')) -notin $entryNames })
    if ($missing.Count -gt 0) { throw ('El ZIP no contiene: ' + ($missing -join ', ')) }
    $forbidden = @($entryNames | Where-Object {
      $_ -match '(^|/)(node_modules|\.next|\.runtime|dist|logs|\.git)(/|$)' -or
      $_ -match '(^|/)\.env$' -or
      $_ -match '(^|/)\.env\.(?!example(?:/|$))' -or
      $_ -match '(^|/)docker-compose\.yml$' -or
      $_ -match '\.(log|out|pid|tmp|lock|swp|swo|pem|key|pfx|p12|zip|rar|7z)$'
    })
    if ($forbidden.Count -gt 0) { throw ('El ZIP contiene archivos excluidos: ' + ($forbidden -join ', ')) }
    $entryCount = $entryNames.Count
  } finally {
    $zip.Dispose()
  }

  Move-Item -LiteralPath $candidateArchive -Destination $archivePath
  $hash = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToUpperInvariant()
  Set-Content -LiteralPath $checksumPath -Value ($hash + '  ' + [System.IO.Path]::GetFileName($archivePath)) -Encoding ascii

  Write-Host "Paquete: $archivePath"
  Write-Host "Entradas verificadas: $entryCount"
  Write-Host "SHA-256: $hash"
  Write-Host 'Aviso: el paquete incluye datos internos de cuentas de prueba; no publicarlo en GitHub público.' -ForegroundColor Yellow
} finally {
  if (Test-Path -LiteralPath $stageRoot -PathType Container) {
    $resolvedStage = [System.IO.Path]::GetFullPath($stageRoot)
    $resolvedTemp = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath()).TrimEnd([char[]]@('\', '/')) + [System.IO.Path]::DirectorySeparatorChar
    if (-not $resolvedStage.StartsWith($resolvedTemp, [System.StringComparison]::OrdinalIgnoreCase)) {
      throw 'No se pudo validar la ruta temporal del empaquetador; se conserva la carpeta de trabajo.'
    }
    Remove-Item -LiteralPath $resolvedStage -Recurse -Force
  }
}
