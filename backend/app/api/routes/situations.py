from io import BytesIO

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from openpyxl import load_workbook
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.situation import SituacionAdministrativa
from app.models.situation_catalog import SituationCatalog
from app.models.user import User
from app.schemas.situation import CedulaBatchRequest, CedulasExcelSearchResponse, SituationCreate, SituationResponse, SituationUpdate
from app.services.audit import write_audit_log
from app.services.excel_service import parse_excel_date, parse_excel_rows, validate_excel_file
from app.services.permissions import allowed_situaciones_for_view, has_action_permission
from app.services.situation_normalizer import canonicalize_situacion

router = APIRouter(prefix="/situaciones", tags=["situaciones"])


def deny_superadmin_record_access(current_user: User) -> None:
    if current_user.role.name == "superadministrador":
        raise HTTPException(
            status_code=403,
            detail="El superadministrador no tiene acceso a consultas ni gestión de registros",
        )


def serialize(row: SituacionAdministrativa) -> SituationResponse:
    return SituationResponse(
        id=row.id,
        cedula=row.cedula,
        primer_apellido=row.primer_apellido,
        segundo_apellido=row.segundo_apellido,
        nombres=row.nombres,
        fecha_solicitud=row.fecha_solicitud,
        fecha_terminacion=row.fecha_terminacion,
        situacion_administrativa_especial=row.situacion_administrativa_especial,
        observaciones=row.observaciones,
        soportes_faltantes=row.soportes_faltantes,
        seguimiento=row.seguimiento,
    )


def validate_situation_exists(db: Session, situacion_nombre: str) -> None:
    item = db.scalar(select(SituationCatalog).where(SituationCatalog.nombre == situacion_nombre))
    if not item:
        raise HTTPException(status_code=400, detail="La Situación Administrativa Especial seleccionada no existe")


def normalize_personal_text(value: str) -> str:
    return " ".join(str(value or "").strip().split()).casefold()


def has_personal_data_conflict(existing: SituacionAdministrativa, payload: SituationCreate) -> bool:
    return any(
        [
            normalize_personal_text(existing.primer_apellido) != normalize_personal_text(payload.primer_apellido),
            normalize_personal_text(existing.segundo_apellido) != normalize_personal_text(payload.segundo_apellido),
            normalize_personal_text(existing.nombres) != normalize_personal_text(payload.nombres),
        ]
    )


@router.get("", response_model=list[SituationResponse])
def list_situaciones(
    cedula: str | None = Query(default=None),
    nombres: str | None = Query(default=None),
    primer_apellido: str | None = Query(default=None),
    segundo_apellido: str | None = Query(default=None),
    fecha_solicitud: str | None = Query(default=None),
    fecha_terminacion: str | None = Query(default=None),
    situacion: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    deny_superadmin_record_access(current_user)
    query = select(SituacionAdministrativa).options(joinedload(SituacionAdministrativa.situacion_catalogo))

    if current_user.role.name == "usuario":
        allowed_names = allowed_situaciones_for_view(db, current_user)
        if not allowed_names:
            return []
        query = query.where(SituacionAdministrativa.situacion_administrativa_especial.in_(allowed_names))

    if cedula:
        query = query.where(SituacionAdministrativa.cedula == cedula.strip())
    if nombres:
        query = query.where(SituacionAdministrativa.nombres.ilike(f"%{nombres.strip()}%"))
    if primer_apellido:
        query = query.where(SituacionAdministrativa.primer_apellido.ilike(f"%{primer_apellido.strip()}%"))
    if segundo_apellido:
        query = query.where(SituacionAdministrativa.segundo_apellido.ilike(f"%{segundo_apellido.strip()}%"))
    if fecha_solicitud:
        query = query.where(SituacionAdministrativa.fecha_solicitud == parse_excel_date(fecha_solicitud))
    if fecha_terminacion:
        query = query.where(SituacionAdministrativa.fecha_terminacion == parse_excel_date(fecha_terminacion))
    if situacion:
        try:
            canonical_situacion = canonicalize_situacion(situacion)
        except ValueError:
            raise HTTPException(status_code=400, detail="Situación Administrativa Especial inválida")
        query = query.where(SituacionAdministrativa.situacion_administrativa_especial == canonical_situacion)

    rows = db.scalars(query.order_by(SituacionAdministrativa.cedula, SituacionAdministrativa.id)).all()
    return [serialize(row) for row in rows]


@router.get("/by-cedula/{cedula}", response_model=list[SituationResponse])
def get_by_cedula(
    cedula: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    deny_superadmin_record_access(current_user)
    rows = db.scalars(
        select(SituacionAdministrativa)
        .options(joinedload(SituacionAdministrativa.situacion_catalogo))
        .where(SituacionAdministrativa.cedula == cedula)
        .order_by(SituacionAdministrativa.id)
    ).all()
    if not rows:
        return []

    allowed_rows = [
        row for row in rows if has_action_permission(db, current_user, row.situacion_administrativa_especial, "view")
    ]
    if not allowed_rows:
        raise HTTPException(status_code=403, detail="No autorizado")

    return [serialize(row) for row in allowed_rows]


@router.get("/{situation_id}", response_model=SituationResponse)
def get_by_id(
    situation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    deny_superadmin_record_access(current_user)
    row = db.scalar(
        select(SituacionAdministrativa)
        .options(joinedload(SituacionAdministrativa.situacion_catalogo))
        .where(SituacionAdministrativa.id == situation_id)
    )
    if not row:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    if not has_action_permission(db, current_user, row.situacion_administrativa_especial, "view"):
        raise HTTPException(status_code=403, detail="No autorizado")

    return serialize(row)


@router.post("", response_model=SituationResponse)
def create_situacion(
    payload: SituationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    deny_superadmin_record_access(current_user)
    validate_situation_exists(db, payload.situacion_administrativa_especial)
    if not has_action_permission(db, current_user, payload.situacion_administrativa_especial, "create"):
        raise HTTPException(status_code=403, detail="No autorizado")

    existing_rows = db.scalars(
        select(SituacionAdministrativa)
        .where(SituacionAdministrativa.cedula == payload.cedula)
        .order_by(SituacionAdministrativa.id)
    ).all()

    if existing_rows:
        canonical_existing = existing_rows[0]
        if has_personal_data_conflict(canonical_existing, payload):
            if not payload.confirmar_unificacion_datos_personales:
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "cedula_personal_data_conflict",
                        "message": "La cédula ya existe con nombres/apellidos diferentes",
                        "existing": {
                            "primer_apellido": canonical_existing.primer_apellido,
                            "segundo_apellido": canonical_existing.segundo_apellido,
                            "nombres": canonical_existing.nombres,
                        },
                    },
                )

            payload = payload.model_copy(
                update={
                    "primer_apellido": canonical_existing.primer_apellido,
                    "segundo_apellido": canonical_existing.segundo_apellido,
                    "nombres": canonical_existing.nombres,
                }
            )

    payload_data = payload.model_dump(exclude={"confirmar_unificacion_datos_personales"})
    row = SituacionAdministrativa(**payload_data)
    db.add(row)
    db.flush()
    write_audit_log(
        db,
        actor_user_id=current_user.id,
        action="INSERT",
        entity="situaciones_administrativas",
        entity_id=str(row.id),
        detail="Creación de registro",
    )
    db.commit()
    db.refresh(row)
    row = db.scalar(
        select(SituacionAdministrativa)
        .options(joinedload(SituacionAdministrativa.situacion_catalogo))
        .where(SituacionAdministrativa.id == row.id)
    )
    return serialize(row)


@router.put("/{situation_id}", response_model=SituationResponse)
def update_situacion(
    situation_id: int,
    payload: SituationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    deny_superadmin_record_access(current_user)
    row = db.scalar(select(SituacionAdministrativa).where(SituacionAdministrativa.id == situation_id))
    if not row:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    validate_situation_exists(db, payload.situacion_administrativa_especial)
    if not has_action_permission(db, current_user, row.situacion_administrativa_especial, "update"):
        raise HTTPException(status_code=403, detail="No autorizado")
    if not has_action_permission(db, current_user, payload.situacion_administrativa_especial, "update"):
        raise HTTPException(status_code=403, detail="No autorizado para cambiar a esa Situación Administrativa Especial")

    for key, value in payload.model_dump().items():
        setattr(row, key, value)

    write_audit_log(
        db,
        actor_user_id=current_user.id,
        action="UPDATE",
        entity="situaciones_administrativas",
        entity_id=str(row.id),
        detail="Actualización de registro",
    )
    db.commit()

    row = db.scalar(
        select(SituacionAdministrativa)
        .options(joinedload(SituacionAdministrativa.situacion_catalogo))
        .where(SituacionAdministrativa.id == situation_id)
    )
    return serialize(row)


@router.delete("/{situation_id}")
def delete_situacion(
    situation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    deny_superadmin_record_access(current_user)
    row = db.scalar(select(SituacionAdministrativa).where(SituacionAdministrativa.id == situation_id))
    if not row:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    if not has_action_permission(db, current_user, row.situacion_administrativa_especial, "delete"):
        raise HTTPException(status_code=403, detail="No autorizado")

    db.delete(row)
    write_audit_log(
        db,
        actor_user_id=current_user.id,
        action="DELETE",
        entity="situaciones_administrativas",
        entity_id=str(situation_id),
        detail="Eliminación de registro",
    )
    db.commit()
    return {"message": "Registro eliminado"}


@router.post("/search/cedulas", response_model=list[SituationResponse])
def search_by_cedulas(
    payload: CedulaBatchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    deny_superadmin_record_access(current_user)
    query = (
        select(SituacionAdministrativa)
        .options(joinedload(SituacionAdministrativa.situacion_catalogo))
        .where(SituacionAdministrativa.cedula.in_(payload.cedulas))
    )

    if current_user.role.name == "usuario":
        allowed_names = allowed_situaciones_for_view(db, current_user)
        if not allowed_names:
            return []
        query = query.where(SituacionAdministrativa.situacion_administrativa_especial.in_(allowed_names))

    rows = db.scalars(query).all()
    return [serialize(row) for row in rows]


@router.post("/search/cedulas-excel", response_model=CedulasExcelSearchResponse)
def search_by_cedulas_excel(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    deny_superadmin_record_access(current_user)
    validate_excel_file(file)
    content = file.file.read()
    workbook = load_workbook(filename=BytesIO(content), read_only=True, data_only=True)
    ws = workbook.active

    headers = [str(value).strip() if value is not None else "" for value in next(ws.iter_rows(min_row=1, max_row=1, values_only=True))]
    if not headers or headers[0] not in {"Cédula", "Cedula", "cedula", "cédula"}:
        raise HTTPException(status_code=400, detail="El archivo debe tener 'Cédula' en la primera columna")

    cedulas: list[str] = []
    for row in ws.iter_rows(min_row=2, values_only=True):
        value = "" if row[0] is None else str(row[0]).strip()
        if not value:
            continue
        if not value.isdigit():
            raise HTTPException(status_code=400, detail=f"Cédula inválida en archivo: {value}")
        cedulas.append(value)

    if not cedulas:
        return {"encontrados": [], "no_encontrados": []}

    query = (
        select(SituacionAdministrativa)
        .options(joinedload(SituacionAdministrativa.situacion_catalogo))
        .where(SituacionAdministrativa.cedula.in_(cedulas))
    )

    if current_user.role.name == "usuario":
        allowed_names = allowed_situaciones_for_view(db, current_user)
        if not allowed_names:
            return []
        query = query.where(SituacionAdministrativa.situacion_administrativa_especial.in_(allowed_names))

    rows = db.scalars(query).all()
    encontrados = [serialize(row) for row in rows]
    found_cedulas = {row.cedula for row in rows}
    no_encontrados = [cedula for cedula in cedulas if cedula not in found_cedulas]

    return {
        "encontrados": encontrados,
        "no_encontrados": no_encontrados,
    }


@router.post("/replace-from-excel")
def replace_all_data_from_excel(
    confirm_replace: bool = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role.name != "superadministrador":
        raise HTTPException(status_code=403, detail="Solo el superadministrador puede realizar esta operación")

    if not confirm_replace:
        raise HTTPException(
            status_code=400,
            detail="Confirmación obligatoria: esta operación reemplaza completamente los datos existentes",
        )

    validate_excel_file(file)
    content = file.file.read()
    rows = parse_excel_rows(content)

    catalog_names = {row.nombre for row in db.scalars(select(SituationCatalog).order_by(SituationCatalog.id)).all()}

    db.execute(delete(SituacionAdministrativa))

    for row in rows:
        excel_row = row.get("__excel_row__", "?")
        try:
            situacion_nombre = canonicalize_situacion(row["Situación Administrativa Especial"])
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Fila {excel_row}: Situación Administrativa Especial inválida: {row['Situación Administrativa Especial']}. "
                    "Debe ser una de las 11 permitidas"
                ),
            )
        if situacion_nombre not in catalog_names:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Fila {excel_row}: Situación Administrativa Especial inválida: {row['Situación Administrativa Especial']}. "
                    "Debe ser una de las 11 permitidas"
                ),
            )

        db.add(
            SituacionAdministrativa(
                cedula=row["Cédula"],
                primer_apellido=row["Primer Apellido"],
                segundo_apellido=row["Segundo Apellido"],
                nombres=row["Nombres"],
                fecha_solicitud=parse_excel_date(row["Fecha de Solicitud"]),
                fecha_terminacion=parse_excel_date(row["Fecha de Terminación"]) if row.get("Fecha de Terminación") else None,
                situacion_administrativa_especial=situacion_nombre,
                observaciones=row["Observaciones"],
                soportes_faltantes=row["Soportes Faltantes"],
                seguimiento=row["Seguimiento"],
            )
        )

    write_audit_log(
        db,
        actor_user_id=current_user.id,
        action="MASS_REPLACE",
        entity="situaciones_administrativas",
        entity_id="all",
        detail=f"Reemplazo masivo confirmado. Registros cargados: {len(rows)}",
    )
    db.commit()

    return {
        "exitoso": True,
        "registros_actualizados": len(rows),
    }
