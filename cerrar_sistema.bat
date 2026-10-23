@echo off
setlocal
cd /d "%~dp0"

where powershell.exe >nul 2>&1
if errorlevel 1 (
  echo No se encontro PowerShell en este equipo.
  pause
  exit /b 1
)

echo Cerrando la API y el frontend de este proyecto...
echo PostgreSQL (puerto 5432) no se modifica.
echo.

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0liberar_puertos.ps1"
set "EXIT_CODE=%ERRORLEVEL%"

echo.
if "%EXIT_CODE%"=="0" (
  echo Sistema cerrado. Ejecuta iniciar_sistema.bat cuando quieras abrirlo de nuevo.
) else (
  echo El sistema no se pudo cerrar. Revisa el mensaje anterior.
  pause
)

exit /b %EXIT_CODE%
