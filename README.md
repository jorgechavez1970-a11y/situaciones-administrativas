# Aplicación de Novedades Administrativas Especiales

Solución full-stack con separación frontend/backend y base de datos PostgreSQL.

## Estructura

- `backend/`: API FastAPI con JWT, RBAC, permisos por Situación Administrativa Especial, auditoría y carga de Excel.
- `frontend/`: cliente web estático (HTML/CSS/JS) consumiendo la API.
- `docker-compose.yml`: stack completo (`postgres` + `backend` + `frontend`).

## Reglas implementadas

- Tabla `situaciones_administrativas` con las mismas columnas del Excel, incluyendo acentos y espacios:
	- `id` (PK técnico autoincremental)
	- `Cédula` (campo de consulta, puede repetirse)
	- `Primer Apellido`
	- `Segundo Apellido`
	- `Nombres`
	- `Fecha de Solicitud`
	- `Situación Administrativa Especial` (FK a `situaciones_catalogo.nombre`)
	- `Observaciones`
	- `Soportes Faltantes`
	- `Seguimiento`
- Validación frontend + backend de campos obligatorios, excepto `Segundo Apellido` y `Fecha de Terminación` que son opcionales.
- Catálogo bloqueado a 11 valores permitidos.
- Roles: `usuario`, `administrador`, `superadministrador`.
- Permisos granulares por Situación Administrativa Especial y acción (`ver`, `crear`, `actualizar`, `eliminar`).
- Auditoría de `INSERT`, `UPDATE`, `DELETE` y `MASS_REPLACE`.
- Carga/validación segura de Excel.
- Reemplazo total solo por superadministrador y con confirmación explícita obligatoria.

## Puesta en marcha rápida

### Opción A: Docker (recomendada)

En Windows también puede usar el ejecutable `LevantarApp.bat` (doble clic) para validar Docker, levantar todo el stack `prod`, esperar salud de la API y abrir el frontend automáticamente.

Para apagar la aplicación con doble clic, use `DetenerApp.bat` (ejecuta `docker compose down` y muestra el estado final).

1. Desde la raíz, ejecute perfil de producción:

```bash
docker compose --profile prod up -d --build
```

El `docker-compose.yml` incluye `healthcheck` para `postgres`, `backend` y `frontend`, con dependencias por estado saludable.

2. Acceda a:

- Frontend: `http://localhost:8080`
- API: `http://localhost:8000`

Para verificar estado de salud de servicios:

```bash
docker compose ps
```

### Perfil de desarrollo (Docker)

Para desarrollo con autoreload en backend:

```bash
docker compose --profile dev up -d --build
```

Endpoints en perfil `dev`:

- Frontend: `http://localhost:8081`
- API: `http://localhost:8001`

3. Credenciales iniciales:

- El perfil `prod` local ya no publica una credencial fija en el repositorio.
- Si la base está vacía, defina `DEFAULT_SUPERADMIN_USERNAME` y `DEFAULT_SUPERADMIN_PASSWORD` en el entorno antes de levantar el stack, o inicialice primero con un perfil controlado de desarrollo.
- En despliegue real use secretos propios y rote cualquier clave temporal tras el primer ingreso.

### Opción B: Ejecución local manual

1. Levante solo PostgreSQL:

```bash
docker compose up -d postgres
```

2. Copie `backend/.env.example` a `backend/.env` y ajuste credenciales.

3. Instale dependencias backend:

```bash
cd backend
pip install -r requirements.txt
```

4. Ejecute API:

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

5. Abra `frontend/index.html` con Live Server o servidor estático equivalente.

## Pruebas automáticas

1. Instale dependencias de desarrollo:

```bash
cd backend
pip install -r requirements-dev.txt
```

2. Ejecute pruebas API:

```bash
pytest -q tests
```

Cobertura actual del suite:

- Login exitoso de superadministrador.
- Confirmación obligatoria para reemplazo masivo (`replace-from-excel`).
- Restricción RBAC: usuario sin permiso `create` no puede crear registros.

## Seed de usuarios demo

Para crear/actualizar cuentas de prueba:

```bash
cd backend
python scripts/seed_demo_users.py
```

Usuarios creados:

- `admin_demo / AdminDemo123!` (administrador, permisos completos por Situación Administrativa Especial)
- `usuario_demo / UsuarioDemo123!` (usuario, solo lectura por Situación Administrativa Especial)

## Nota de seguridad para producción

- No despliegue con secretos ni credenciales de ejemplo.
- Defina `SECRET_KEY` con al menos 32 caracteres aleatorios.
- Defina `TRUSTED_HOSTS` con los dominios o IP reales del servicio.
- Use HTTPS y un reverse proxy (Nginx/Traefik).
- Restrinja CORS a dominios reales.
- Gestione secretos con un vault o variables seguras del entorno.
- Limite tamaño de carga de archivos en proxy y API.
- Mantenga `bcrypt==4.0.1` para compatibilidad estable con `passlib`.
