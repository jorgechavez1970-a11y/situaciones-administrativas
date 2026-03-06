BEGIN;

CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(30) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(120) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role_id INT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS situaciones_catalogo (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS situaciones_administrativas (
    id SERIAL PRIMARY KEY,
    "Cédula" VARCHAR(20) NOT NULL,
    "Primer Apellido" VARCHAR(100) NOT NULL,
    "Segundo Apellido" VARCHAR(100) NULL,
    "Nombres" VARCHAR(150) NOT NULL,
    "Fecha de Solicitud" DATE NOT NULL,
    "Fecha de Terminación" DATE NULL,
    "Situación Administrativa Especial" VARCHAR(80) NOT NULL REFERENCES situaciones_catalogo(nombre) ON DELETE RESTRICT,
    "Observaciones" TEXT NOT NULL,
    "Soportes Faltantes" TEXT NOT NULL,
    "Seguimiento" TEXT NOT NULL,
    CONSTRAINT chk_cedula_no_vacia CHECK (length(trim("Cédula")) > 0),
    CONSTRAINT chk_primer_apellido_no_vacio CHECK (length(trim("Primer Apellido")) > 0),
    CONSTRAINT chk_nombres_no_vacio CHECK (length(trim("Nombres")) > 0),
    CONSTRAINT chk_observaciones_no_vacio CHECK (length(trim("Observaciones")) > 0),
    CONSTRAINT chk_soportes_faltantes_no_vacio CHECK (length(trim("Soportes Faltantes")) > 0),
    CONSTRAINT chk_seguimiento_no_vacio CHECK (length(trim("Seguimiento")) > 0),
    CONSTRAINT chk_fecha_solicitud_no_futura CHECK ("Fecha de Solicitud" <= (NOW() AT TIME ZONE 'America/Bogota')::date),
    CONSTRAINT chk_fecha_terminacion_no_futura CHECK ("Fecha de Terminación" IS NULL OR "Fecha de Terminación" <= (NOW() AT TIME ZONE 'America/Bogota')::date)
);

CREATE TABLE IF NOT EXISTS user_situation_permissions (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    situacion_id INT NOT NULL REFERENCES situaciones_catalogo(id) ON DELETE CASCADE,
    can_view BOOLEAN NOT NULL DEFAULT FALSE,
    can_create BOOLEAN NOT NULL DEFAULT FALSE,
    can_update BOOLEAN NOT NULL DEFAULT FALSE,
    can_delete BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_user_situation_permission UNIQUE (user_id, situacion_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    actor_user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(50) NOT NULL,
    entity VARCHAR(80) NOT NULL,
    entity_id VARCHAR(120) NOT NULL,
    detail TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role_id ON users (role_id);
CREATE INDEX IF NOT EXISTS idx_users_created_at ON users (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_situaciones_nombres ON situaciones_administrativas ("Nombres");
CREATE INDEX IF NOT EXISTS idx_situaciones_apellidos ON situaciones_administrativas ("Primer Apellido", "Segundo Apellido");
CREATE INDEX IF NOT EXISTS idx_situaciones_fecha ON situaciones_administrativas ("Fecha de Solicitud");
CREATE INDEX IF NOT EXISTS idx_situaciones_tipificacion ON situaciones_administrativas ("Situación Administrativa Especial");
CREATE INDEX IF NOT EXISTS idx_situaciones_cedula ON situaciones_administrativas ("Cédula");

CREATE INDEX IF NOT EXISTS idx_permissions_user_id ON user_situation_permissions (user_id);
CREATE INDEX IF NOT EXISTS idx_permissions_situacion_id ON user_situation_permissions (situacion_id);

CREATE INDEX IF NOT EXISTS idx_audit_actor_user_id ON audit_logs (actor_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs (created_at DESC);

INSERT INTO roles (name)
VALUES ('usuario'), ('administrador'), ('superadministrador')
ON CONFLICT (name) DO NOTHING;

INSERT INTO situaciones_catalogo (nombre)
VALUES
    ('Salud'),
    ('Acoso'),
    ('Padre o Madre Cabeza de Familia'),
    ('Sindical'),
    ('Lactante'),
    ('Gestante'),
    ('Maternidad'),
    ('Paternidad'),
    ('Discapacidad'),
    ('Judicial'),
    ('Prepensionado')
ON CONFLICT (nombre) DO NOTHING;

COMMIT;
