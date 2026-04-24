from sqlalchemy import text
from sqlalchemy.orm import Session


def migrate_situaciones_pk_to_id(db: Session) -> None:
    bind = db.get_bind()
    if bind is None or bind.dialect.name != "postgresql":
        return

    db.execute(
        text(
            'ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS force_password_change BOOLEAN NOT NULL DEFAULT FALSE'
        )
    )

    # Normalize legacy mojibake column names before applying the rest of the migration.
    db.execute(
        text(
            """
            DO $$
            BEGIN
              IF EXISTS (
                SELECT 1
                FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name = 'situaciones_administrativas'
                  AND column_name = 'CÃ©dula'
              ) THEN
                ALTER TABLE situaciones_administrativas RENAME COLUMN "CÃ©dula" TO "Cédula";
              END IF;

              IF EXISTS (
                SELECT 1
                FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name = 'situaciones_administrativas'
                  AND column_name = 'Fecha de TerminaciÃ³n'
              ) THEN
                ALTER TABLE situaciones_administrativas RENAME COLUMN "Fecha de TerminaciÃ³n" TO "Fecha de Terminación";
              END IF;
            END
            $$;
            """
        )
    )

    db.execute(
        text(
            'ALTER TABLE IF EXISTS situaciones_administrativas ADD COLUMN IF NOT EXISTS id BIGSERIAL'
        )
    )
    db.execute(
        text(
            'ALTER TABLE IF EXISTS situaciones_administrativas ADD COLUMN IF NOT EXISTS "Fecha de Terminación" DATE'
        )
    )
    db.execute(
        text(
            """
            UPDATE situaciones_administrativas
            SET id = nextval(pg_get_serial_sequence('situaciones_administrativas', 'id'))
            WHERE id IS NULL
            """
        )
    )
    db.execute(
        text(
            """
            DO $$
            DECLARE
              pk_name text;
            BEGIN
              SELECT con.conname
              INTO pk_name
              FROM pg_constraint con
              JOIN pg_class rel ON rel.oid = con.conrelid
              JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
              WHERE con.contype = 'p'
                AND rel.relname = 'situaciones_administrativas'
                AND nsp.nspname = current_schema();

              IF pk_name IS NOT NULL THEN
                EXECUTE format('ALTER TABLE situaciones_administrativas DROP CONSTRAINT %I', pk_name);
              END IF;
            END
            $$;
            """
        )
    )
    db.execute(
        text(
            """
            DO $$
            BEGIN
              IF NOT EXISTS (
                SELECT 1
                FROM pg_constraint con
                JOIN pg_class rel ON rel.oid = con.conrelid
                JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
                WHERE con.contype = 'p'
                  AND rel.relname = 'situaciones_administrativas'
                  AND nsp.nspname = current_schema()
              ) THEN
                ALTER TABLE situaciones_administrativas
                  ADD CONSTRAINT situaciones_administrativas_pkey PRIMARY KEY (id);
              END IF;
            END
            $$;
            """
        )
    )
    db.execute(
        text(
            """
            DO $$
            DECLARE
              constraint_name text;
            BEGIN
              FOR constraint_name IN
                SELECT con.conname
                FROM pg_constraint con
                JOIN pg_class rel ON rel.oid = con.conrelid
                JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
                WHERE rel.relname = 'situaciones_administrativas'
                  AND nsp.nspname = current_schema()
                  AND con.contype = 'u'
                  AND EXISTS (
                    SELECT 1
                    FROM unnest(con.conkey) AS key_col(attnum)
                    JOIN pg_attribute att
                      ON att.attrelid = rel.oid
                     AND att.attnum = key_col.attnum
                    WHERE att.attname = 'Cédula'
                  )
              LOOP
                EXECUTE format('ALTER TABLE situaciones_administrativas DROP CONSTRAINT %I', constraint_name);
              END LOOP;
            END
            $$;
            """
        )
    )
    db.execute(
        text(
            """
            DO $$
            DECLARE
              index_name text;
            BEGIN
              FOR index_name IN
                SELECT idx.relname
                FROM pg_class tbl
                JOIN pg_namespace nsp ON nsp.oid = tbl.relnamespace
                JOIN pg_index ind ON ind.indrelid = tbl.oid
                JOIN pg_class idx ON idx.oid = ind.indexrelid
                WHERE tbl.relname = 'situaciones_administrativas'
                  AND nsp.nspname = current_schema()
                  AND ind.indisunique = true
                  AND ind.indisprimary = false
                  AND EXISTS (
                    SELECT 1
                    FROM unnest(ind.indkey) AS key_col(attnum)
                    JOIN pg_attribute att
                      ON att.attrelid = tbl.oid
                     AND att.attnum = key_col.attnum
                    WHERE att.attname = 'Cédula'
                  )
              LOOP
                EXECUTE format('DROP INDEX IF EXISTS %I.%I', current_schema(), index_name);
              END LOOP;
            END
            $$;
            """
        )
    )
    db.execute(
        text('CREATE INDEX IF NOT EXISTS idx_situaciones_cedula ON situaciones_administrativas ("Cédula")')
    )
    db.execute(
        text(
            """
            UPDATE situaciones_administrativas
            SET "Fecha de Solicitud" = (NOW() AT TIME ZONE 'America/Bogota')::date
            WHERE "Fecha de Solicitud" > (NOW() AT TIME ZONE 'America/Bogota')::date
            """
        )
    )
    db.execute(
        text(
            """
            DO $$
            BEGIN
              IF EXISTS (
                SELECT 1
                FROM pg_constraint con
                JOIN pg_class rel ON rel.oid = con.conrelid
                JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
                WHERE rel.relname = 'situaciones_administrativas'
                  AND nsp.nspname = current_schema()
                  AND con.conname = 'chk_fecha_solicitud_no_futura'
              ) THEN
                ALTER TABLE situaciones_administrativas DROP CONSTRAINT chk_fecha_solicitud_no_futura;
              END IF;

              ALTER TABLE situaciones_administrativas
                ADD CONSTRAINT chk_fecha_solicitud_no_futura
                CHECK ("Fecha de Solicitud" <= (NOW() AT TIME ZONE 'America/Bogota')::date);
            END
            $$;
            """
        )
    )
    db.execute(
        text(
            """
            DO $$
            BEGIN
              IF EXISTS (
                SELECT 1
                FROM pg_constraint con
                JOIN pg_class rel ON rel.oid = con.conrelid
                JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
                WHERE rel.relname = 'situaciones_administrativas'
                  AND nsp.nspname = current_schema()
                  AND con.conname = 'chk_segundo_apellido_no_vacio'
              ) THEN
                ALTER TABLE situaciones_administrativas DROP CONSTRAINT chk_segundo_apellido_no_vacio;
              END IF;
            END
            $$;
            """
        )
    )
    db.execute(
        text(
            'ALTER TABLE IF EXISTS situaciones_administrativas ALTER COLUMN "Segundo Apellido" DROP NOT NULL'
        )
    )
    db.execute(
        text(
            """
            DO $$
            BEGIN
              IF EXISTS (
                SELECT 1
                FROM pg_constraint con
                JOIN pg_class rel ON rel.oid = con.conrelid
                JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
                WHERE rel.relname = 'situaciones_administrativas'
                  AND nsp.nspname = current_schema()
                  AND con.conname = 'chk_fecha_terminacion_no_futura'
              ) THEN
                ALTER TABLE situaciones_administrativas DROP CONSTRAINT chk_fecha_terminacion_no_futura;
              END IF;
            END
            $$;
            """
        )
    )
