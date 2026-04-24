# Despliegue Linux (on-premise)

Esta carpeta contiene los archivos para levantar la app en Linux en dos ambientes:

- `dev`
- `prod`

## Requisitos

- Docker Engine 24+
- Docker Compose Plugin (`docker compose`)

## 1) Preparar variables de entorno

Desde `deploy/linux`:

```bash
cp .env.dev.example .env.dev
cp .env.prod.example .env.prod
```

Edite claves, `TRUSTED_HOSTS`, `CORS_ORIGINS` y cualquier bootstrap de superadministrador antes de usar `prod`.

## 2) Levantar ambiente de desarrollo

```bash
chmod +x up-dev.sh down-dev.sh logs-dev.sh status-dev.sh
./up-dev.sh
```

Servicios:

- Frontend: `http://localhost:8081`
- API: `http://localhost:8001`

## 3) Levantar ambiente de producción

```bash
chmod +x up-prod.sh down-prod.sh logs-prod.sh status-prod.sh
./up-prod.sh
```

Servicios:

- Frontend: `http://localhost:8080`
- API: `http://localhost:8000`

Importante:

- `SECRET_KEY` debe ser propia, larga y aleatoria.
- `TRUSTED_HOSTS` debe listar los hosts reales del servidor.
- `DEFAULT_SUPERADMIN_USERNAME` y `DEFAULT_SUPERADMIN_PASSWORD` son opcionales en `prod`; si se usan para una base vacía, deben rotarse después del primer ingreso.

## Comandos útiles

- Logs dev: `./logs-dev.sh`
- Logs prod: `./logs-prod.sh`
- Estado dev: `./status-dev.sh`
- Estado prod: `./status-prod.sh`
- Bajar dev: `./down-dev.sh`
- Bajar prod: `./down-prod.sh`

## Notas

- Los scripts usan proyectos Compose distintos (`situaciones_dev` y `situaciones_prod`) para evitar conflictos.
- Puede ejecutar `dev` y `prod` en la misma máquina cambiando puertos en los `.env`.
