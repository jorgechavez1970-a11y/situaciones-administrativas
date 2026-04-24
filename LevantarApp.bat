@echo off
setlocal

cd /d "%~dp0"

echo ================================================
echo   Situaciones Administrativas - Inicio rapido
echo ================================================
echo.

echo [1/4] Verificando Docker...
where docker >nul 2>nul
if errorlevel 1 (
  echo ERROR: Docker no esta instalado o no esta en el PATH.
  echo Instala Docker Desktop y vuelve a intentar.
  pause
  exit /b 1
)

docker info >nul 2>nul
if errorlevel 1 (
  echo ERROR: Docker no responde.
  echo Abre Docker Desktop y espera a que termine de iniciar.
  pause
  exit /b 1
)

echo [2/4] Levantando servicios en perfil prod...
docker compose --profile prod up -d --build
if errorlevel 1 (
  echo ERROR: No se pudo levantar el stack con Docker Compose.
  docker compose ps
  pause
  exit /b 1
)

echo [3/4] Esperando a que la API este lista (http://localhost:8000/health)...
set /a MAX_TRIES=60
set /a TRY=0

:wait_api
set STATUS=0
set /a TRY+=1
for /f %%i in ('powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing http://localhost:8000/health -TimeoutSec 2).StatusCode } catch { 0 }"') do set STATUS=%%i

if "%STATUS%"=="200" goto api_ok
if %TRY% GEQ %MAX_TRIES% goto timeout

timeout /t 2 /nobreak >nul
goto wait_api

:api_ok
echo [4/4] Verificando frontend (http://localhost:8080)...
set WEB_STATUS=0
for /f %%i in ('powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing http://localhost:8080 -TimeoutSec 2).StatusCode } catch { 0 }"') do set WEB_STATUS=%%i

echo.
echo Aplicacion lista para usar.
echo Frontend: http://localhost:8080
echo API:      http://localhost:8000
echo Nota: si es una base nueva, configura primero las credenciales bootstrap
echo       mediante variables de entorno o usa el perfil de desarrollo controlado.
echo.

if "%WEB_STATUS%"=="200" (
  start "" "http://localhost:8080"
) else (
  echo Nota: el frontend puede tardar unos segundos mas en responder.
)

exit /b 0

:timeout
echo.
echo ERROR: Tiempo de espera agotado. Revisa el estado de los contenedores:
docker compose ps
echo.
echo Puedes revisar logs con:
echo docker compose logs -f
pause
exit /b 1
