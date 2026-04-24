# Backend - Novedades Administrativas Especiales

API REST con FastAPI + PostgreSQL, autenticación JWT, RBAC por rol y permisos granulares por Novedad Administrativa Especial.

## Requisitos

- Python 3.11+
- PostgreSQL 16 (o Docker)

## Configuración

1. Crear archivo `.env` en `backend/` a partir de `.env.example`.
2. Ajustar `SECRET_KEY` y `DATABASE_URL`.
3. Instalar dependencias:

```bash
pip install -r requirements.txt
```

## Ejecutar PostgreSQL con Docker

En la raíz del proyecto:

```bash
docker compose up -d
```

Esto ejecuta `backend/sql/01_schema.sql` para crear tablas, índices, restricciones y catálogo.

## Ejecutar API

Desde `backend/`:

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

## Credencial inicial de superadministrador

Se crea automáticamente si no existe:

- Usuario: valor de `DEFAULT_SUPERADMIN_USERNAME`
- Contraseña: valor de `DEFAULT_SUPERADMIN_PASSWORD`

En producción es opcional. Si la usa para inicializar una base vacía, defina una clave temporal fuerte y rótela al primer ingreso.

## Endpoints principales

- `POST /api/auth/login`
- `GET /api/catalog/situaciones`
- `POST /api/users` (solo superadministrador)
- `GET /api/users` (administrador/superadministrador)
- `PUT /api/permissions/users/{user_id}` (administrador/superadministrador)
- `GET /api/permissions/users/{user_id}`
- `GET /api/situaciones` (búsqueda avanzada)
- `GET /api/situaciones/by-cedula/{cedula}` (puede retornar múltiples registros)
- `GET /api/situaciones/{id}`
- `POST /api/situaciones` (validación estricta)
- `PUT /api/situaciones/{id}`
- `DELETE /api/situaciones/{id}`
- `POST /api/situaciones/search/cedulas`
- `POST /api/situaciones/search/cedulas-excel`
- `POST /api/situaciones/replace-from-excel` (solo superadministrador + confirmación obligatoria)
- `GET /api/audit/logs` (solo superadministrador)
