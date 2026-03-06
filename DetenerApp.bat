@echo off
setlocal

cd /d "%~dp0"

echo ================================================
echo   Situaciones Administrativas - Detener app
echo ================================================
echo.

echo [1/3] Verificando Docker...
where docker >nul 2>nul
if errorlevel 1 (
  echo ERROR: Docker no esta instalado o no esta en el PATH.
  pause
  exit /b 1
)

docker info >nul 2>nul
if errorlevel 1 (
  echo ERROR: Docker no responde.
  echo Abre Docker Desktop y vuelve a intentar.
  pause
  exit /b 1
)

echo [2/3] Deteniendo y removiendo contenedores del proyecto...
docker compose down
if errorlevel 1 (
  echo ERROR: No se pudo ejecutar docker compose down.
  docker compose ps
  pause
  exit /b 1
)

echo [3/3] Estado actual:
docker compose ps
echo.
echo Aplicacion detenida correctamente.
pause
exit /b 0