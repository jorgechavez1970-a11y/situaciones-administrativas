import json
import unicodedata
from collections import Counter, defaultdict
from io import BytesIO

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from openpyxl import load_workbook
from sqlalchemy import String, cast, delete, func, or_, select
from sqlalchemy.orm import Session, joinedload
from pydantic import TypeAdapter, ValidationError

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.situation import SituacionAdministrativa
from app.models.situation_catalog import SituationCatalog
from app.models.user import User
from app.schemas.situation import (
    CedulaBatchRequest,
    CedulasExcelSearchResponse,
    ExcelImportConflictPreview,
    ExcelImportPreviewResponse,
    ExcelImportResolution,
    ExcelImportResultResponse,
    PersonalIdentityData,
    SituationCreate,
    SituationDeleteRequest,
    SituationResponse,
    SituationUpdate,
)
from app.services.audit import write_audit_log
from app.services.excel_service import parse_excel_date, parse_excel_rows, validate_excel_file
from app.services.permissions import allowed_situaciones_for_view, has_action_permission
from app.services.situation_normalizer import canonicalize_situacion

router = APIRouter(prefix="/situaciones", tags=["situaciones"])


ACCENTED_CHARS = "ÁÀÄÂÃáàäâãÉÈËÊéèëêÍÌÏÎíìïîÓÒÖÔÕóòöôõÚÙÜÛúùüûÑñÇç"
PLAIN_CHARS = "AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuNnCc"


def normalize_keyword_text(value: str) -> str:
    # Normalize spaces, remove accents and lowercase for robust keyword search.
    collapsed = " ".join(value.strip().split())
    without_accents = "".join(
        char for char in unicodedata.normalize("NFD", collapsed) if unicodedata.category(char) != "Mn"
    )
    return without_accents.casefold()


def normalize_db_text(expression):
    normalized = func.translate(expression, ACCENTED_CHARS, PLAIN_CHARS)
    # Handle decomposed Unicode accents (e.g. i + combining acute).
    normalized = func.replace(normalized, "\u0301", "")
    normalized = func.replace(normalized, "\u0300", "")
    normalized = func.replace(normalized, "\u0308", "")
    normalized = func.replace(normalized, "\u0302", "")
    normalized = func.replace(normalized, "\u0303", "")
    normalized = func.replace(normalized, "\u0327", "")
    return func.lower(func.trim(normalized))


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
    return " ".join(str(value or "").strip().split())


def has_personal_data_conflict(existing: SituacionAdministrativa, payload: SituationCreate) -> bool:
    return any(
        [
            normalize_personal_text(existing.primer_apellido) != normalize_personal_text(payload.primer_apellido),
            normalize_personal_text(existing.segundo_apellido) != normalize_personal_text(payload.segundo_apellido),
            normalize_personal_text(existing.nombres) != normalize_personal_text(payload.nombres),
        ]
    )


def build_identity_data(*, primer_apellido: str, segundo_apellido: str | None, nombres: str) -> PersonalIdentityData:
    return PersonalIdentityData(
        primer_apellido=primer_apellido,
        segundo_apellido=segundo_apellido,
        nombres=nombres,
    )


def build_row_identity_data(row: SituacionAdministrativa) -> PersonalIdentityData:
    return build_identity_data(
        primer_apellido=row.primer_apellido,
        segundo_apellido=row.segundo_apellido,
        nombres=row.nombres,
    )


def build_excel_identity_data(row: dict[str, str]) -> PersonalIdentityData:
    return build_identity_data(
        primer_apellido=row["Primer Apellido"],
        segundo_apellido=row.get("Segundo Apellido") or None,
        nombres=row["Nombres"],
    )


def identities_match(left: PersonalIdentityData, right: PersonalIdentityData) -> bool:
    return (
        normalize_personal_text(left.primer_apellido) == normalize_personal_text(right.primer_apellido)
        and normalize_personal_text(left.segundo_apellido) == normalize_personal_text(right.segundo_apellido)
        and normalize_personal_text(left.nombres) == normalize_personal_text(right.nombres)
    )


def get_existing_identity_variants(rows: list[SituacionAdministrativa]) -> int:
    variants = {
        (
            normalize_personal_text(row.primer_apellido),
            normalize_personal_text(row.segundo_apellido),
            normalize_personal_text(row.nombres),
        )
        for row in rows
    }
    return len(variants)


def group_excel_rows_by_cedula(rows: list[dict[str, str]]) -> dict[str, list[dict[str, str]]]:
    grouped: dict[str, list[dict[str, str]]] = defaultdict(list)
    for row in rows:
        grouped[row["Cédula"]].append(row)
    return grouped


def load_existing_rows_by_cedula(db: Session, cedulas: list[str]) -> dict[str, list[SituacionAdministrativa]]:
    if not cedulas:
        return {}

    rows = db.scalars(
        select(SituacionAdministrativa)
        .where(SituacionAdministrativa.cedula.in_(cedulas))
        .order_by(SituacionAdministrativa.cedula, SituacionAdministrativa.id)
    ).all()
    grouped: dict[str, list[SituacionAdministrativa]] = defaultdict(list)
    for row in rows:
        grouped[row.cedula].append(row)
    return grouped


def build_import_conflicts(
    grouped_excel_rows: dict[str, list[dict[str, str]]],
    existing_rows_by_cedula: dict[str, list[SituacionAdministrativa]],
) -> list[ExcelImportConflictPreview]:
    conflicts: list[ExcelImportConflictPreview] = []

    for cedula, excel_rows in grouped_excel_rows.items():
        existing_rows = existing_rows_by_cedula.get(cedula, [])
        if not existing_rows:
            continue

        existing_identity = build_row_identity_data(existing_rows[0])
        uploaded_identity = build_excel_identity_data(excel_rows[0])
        if identities_match(existing_identity, uploaded_identity):
            continue

        conflicts.append(
            ExcelImportConflictPreview(
                cedula=cedula,
                uploaded_rows_count=len(excel_rows),
                existing_records_count=len(existing_rows),
                existing_variants_count=get_existing_identity_variants(existing_rows),
                existing_identity=existing_identity,
                uploaded_identity=uploaded_identity,
            )
        )

    return conflicts


def parse_import_resolutions(raw_value: str) -> dict[str, ExcelImportResolution]:
    if not raw_value.strip():
        return {}

    try:
        payload = json.loads(raw_value)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail=f"Resoluciones inválidas: {exc.msg}")

    try:
        resolutions = TypeAdapter(list[ExcelImportResolution]).validate_python(payload)
    except ValidationError as exc:
        # Keep a JSON-safe error payload for FastAPI responses.
        messages = [str(item.get("msg", "Resolución inválida")) for item in exc.errors()]
        raise HTTPException(status_code=400, detail=messages)

    return {item.cedula: item for item in resolutions}


def resolve_conflict_identity(
    *,
    resolution: ExcelImportResolution,
    existing_identity: PersonalIdentityData,
    uploaded_identity: PersonalIdentityData,
) -> PersonalIdentityData:
    if resolution.strategy == "database":
        return existing_identity
    if resolution.strategy == "uploaded":
        return uploaded_identity
    return build_identity_data(
        primer_apellido=resolution.primer_apellido or "",
        segundo_apellido=resolution.segundo_apellido,
        nombres=resolution.nombres or "",
    )


@router.get("", response_model=list[SituationResponse])
def list_situaciones(
    cedula: str | None = Query(default=None),
    keyword: str | None = Query(default=None),
    nombres: str | None = Query(default=None),
    primer_apellido: str | None = Query(default=None),
    segundo_apellido: str | None = Query(default=None),
    fecha_solicitud_desde: str | None = Query(default=None),
    fecha_solicitud_hasta: str | None = Query(default=None),
    fecha_terminacion_desde: str | None = Query(default=None),
    fecha_terminacion_hasta: str | None = Query(default=None),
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
    if keyword:
        normalized_keyword = normalize_keyword_text(keyword)
        keyword_date = None
        try:
            keyword_date = parse_excel_date(keyword)
        except Exception:
            keyword_date = None

        like_keyword = f"%{normalized_keyword}%"
        contains_conditions = [
            normalize_db_text(func.coalesce(SituacionAdministrativa.cedula, "")).like(like_keyword),
            normalize_db_text(func.coalesce(SituacionAdministrativa.nombres, "")).like(like_keyword),
            normalize_db_text(func.coalesce(SituacionAdministrativa.primer_apellido, "")).like(like_keyword),
            normalize_db_text(func.coalesce(SituacionAdministrativa.segundo_apellido, "")).like(like_keyword),
            normalize_db_text(func.coalesce(SituacionAdministrativa.situacion_administrativa_especial, "")).like(like_keyword),
            normalize_db_text(func.coalesce(SituacionAdministrativa.observaciones, "")).like(like_keyword),
            normalize_db_text(func.coalesce(SituacionAdministrativa.soportes_faltantes, "")).like(like_keyword),
            normalize_db_text(func.coalesce(SituacionAdministrativa.seguimiento, "")).like(like_keyword),
            normalize_db_text(func.coalesce(cast(SituacionAdministrativa.fecha_solicitud, String), "")).like(like_keyword),
            normalize_db_text(func.coalesce(cast(SituacionAdministrativa.fecha_terminacion, String), "")).like(like_keyword),
        ]
        if keyword_date is not None:
            contains_conditions.extend(
                [
                    SituacionAdministrativa.fecha_solicitud == keyword_date,
                    SituacionAdministrativa.fecha_terminacion == keyword_date,
                ]
            )

        query = query.where(or_(*contains_conditions))
    if nombres:
        query = query.where(SituacionAdministrativa.nombres.ilike(f"%{nombres.strip()}%"))
    if primer_apellido:
        query = query.where(SituacionAdministrativa.primer_apellido.ilike(f"%{primer_apellido.strip()}%"))
    if segundo_apellido:
        query = query.where(SituacionAdministrativa.segundo_apellido.ilike(f"%{segundo_apellido.strip()}%"))
    if fecha_solicitud_desde and not fecha_solicitud_hasta:
        raise HTTPException(status_code=400, detail="Debe indicar Fecha Solicitud Hasta cuando usa Fecha Solicitud Desde")
    if fecha_solicitud_hasta and not fecha_solicitud_desde:
        raise HTTPException(status_code=400, detail="Debe indicar Fecha Solicitud Desde cuando usa Fecha Solicitud Hasta")
    if fecha_terminacion_desde and not fecha_terminacion_hasta:
        raise HTTPException(status_code=400, detail="Debe indicar Fecha Terminación Hasta cuando usa Fecha Terminación Desde")
    if fecha_terminacion_hasta and not fecha_terminacion_desde:
        raise HTTPException(status_code=400, detail="Debe indicar Fecha Terminación Desde cuando usa Fecha Terminación Hasta")

    if fecha_solicitud_desde and fecha_solicitud_hasta:
        fecha_solicitud_desde_value = parse_excel_date(fecha_solicitud_desde)
        fecha_solicitud_hasta_value = parse_excel_date(fecha_solicitud_hasta)
        if fecha_solicitud_desde_value > fecha_solicitud_hasta_value:
            raise HTTPException(status_code=400, detail="Rango inválido en Fecha de Solicitud: desde no puede ser mayor que hasta")
        query = query.where(SituacionAdministrativa.fecha_solicitud >= fecha_solicitud_desde_value)
        query = query.where(SituacionAdministrativa.fecha_solicitud <= fecha_solicitud_hasta_value)
    if fecha_terminacion_desde and fecha_terminacion_hasta:
        fecha_terminacion_desde_value = parse_excel_date(fecha_terminacion_desde)
        fecha_terminacion_hasta_value = parse_excel_date(fecha_terminacion_hasta)
        if fecha_terminacion_desde_value > fecha_terminacion_hasta_value:
            raise HTTPException(status_code=400, detail="Rango inválido en Fecha de Terminación: desde no puede ser mayor que hasta")
        query = query.where(SituacionAdministrativa.fecha_terminacion >= fecha_terminacion_desde_value)
        query = query.where(SituacionAdministrativa.fecha_terminacion <= fecha_terminacion_hasta_value)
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

            strategy = payload.estrategia_unificacion_datos_personales or "existing"
            if strategy == "existing":
                payload = payload.model_copy(
                    update={
                        "primer_apellido": canonical_existing.primer_apellido,
                        "segundo_apellido": canonical_existing.segundo_apellido,
                        "nombres": canonical_existing.nombres,
                    }
                )
            elif strategy == "requested":
                normalized_primer_apellido = payload.primer_apellido
                normalized_segundo_apellido = payload.segundo_apellido
                normalized_nombres = payload.nombres
                for existing_row in existing_rows:
                    existing_row.primer_apellido = normalized_primer_apellido
                    existing_row.segundo_apellido = normalized_segundo_apellido
                    existing_row.nombres = normalized_nombres
            else:
                raise HTTPException(status_code=400, detail="Estrategia de unificación inválida")

    payload_data = payload.model_dump(
        exclude={
            "confirmar_unificacion_datos_personales",
            "estrategia_unificacion_datos_personales",
        }
    )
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

    motivo = " ".join(str(payload.motivo or "").strip().split())
    if len(motivo) < 3:
        raise HTTPException(status_code=400, detail="Debe indicar el motivo de la actualización")

    original_primer_apellido = row.primer_apellido
    original_segundo_apellido = row.segundo_apellido
    original_nombres = row.nombres

    for key, value in payload.model_dump(exclude={"motivo"}).items():
        setattr(row, key, value)

    identity_changed = any([
        original_primer_apellido != row.primer_apellido,
        original_segundo_apellido != row.segundo_apellido,
        original_nombres != row.nombres,
    ])
    affected_records = 1
    if identity_changed:
        sibling_rows = db.scalars(
            select(SituacionAdministrativa).where(
                SituacionAdministrativa.cedula == row.cedula,
                SituacionAdministrativa.id != row.id,
            )
        ).all()
        for sibling in sibling_rows:
            sibling.primer_apellido = row.primer_apellido
            sibling.segundo_apellido = row.segundo_apellido
            sibling.nombres = row.nombres
        affected_records += len(sibling_rows)

    write_audit_log(
        db,
        actor_user_id=current_user.id,
        action="UPDATE",
        entity="situaciones_administrativas",
        entity_id=str(row.id),
        detail=(
            (
                f"Actualización de registro. Motivo: {motivo}. "
                f"Cédula: {row.cedula}. "
                f"Nombre: {row.primer_apellido} {row.segundo_apellido or ''} {row.nombres}. "
                f"Identidad propagada a {affected_records} registro(s) con la cédula {row.cedula}."
            ).replace("  ", " ").strip()
            if identity_changed
            else (
                f"Actualización de registro. Motivo: {motivo}. "
                f"Cédula: {row.cedula}. "
                f"Nombre: {row.primer_apellido} {row.segundo_apellido or ''} {row.nombres}"
            ).replace("  ", " ").strip()
        ),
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
    payload: SituationDeleteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    deny_superadmin_record_access(current_user)
    row = db.scalar(select(SituacionAdministrativa).where(SituacionAdministrativa.id == situation_id))
    if not row:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    if not has_action_permission(db, current_user, row.situacion_administrativa_especial, "delete"):
        raise HTTPException(status_code=403, detail="No autorizado")

    motivo = " ".join(str(payload.motivo or "").strip().split())
    if len(motivo) < 3:
        raise HTTPException(status_code=400, detail="Debe indicar el motivo de la eliminación")

    db.delete(row)
    write_audit_log(
        db,
        actor_user_id=current_user.id,
        action="DELETE",
        entity="situaciones_administrativas",
        entity_id=str(situation_id),
        detail=(
            f"Eliminación de registro. Motivo: {motivo}. "
            f"Cédula: {row.cedula}. "
            f"Nombre: {row.primer_apellido} {row.segundo_apellido or ''} {row.nombres}".replace("  ", " ").strip()
        ),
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
            return {
                "encontrados": [],
                "no_encontrados": cedulas,
            }
        query = query.where(SituacionAdministrativa.situacion_administrativa_especial.in_(allowed_names))

    rows = db.scalars(query).all()
    encontrados = [serialize(row) for row in rows]
    found_cedulas = {row.cedula for row in rows}
    no_encontrados = [cedula for cedula in cedulas if cedula not in found_cedulas]

    return {
        "encontrados": encontrados,
        "no_encontrados": no_encontrados,
    }


@router.post("/import-from-excel/preview", response_model=ExcelImportPreviewResponse)
def preview_import_from_excel(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role.name != "superadministrador":
        raise HTTPException(status_code=403, detail="Solo el superadministrador puede realizar esta operación")

    validate_excel_file(file)
    content = file.file.read()
    rows = parse_excel_rows(content)
    grouped_excel_rows = group_excel_rows_by_cedula(rows)
    existing_rows_by_cedula = load_existing_rows_by_cedula(db, list(grouped_excel_rows.keys()))
    conflicts = build_import_conflicts(grouped_excel_rows, existing_rows_by_cedula)

    total_cedulas_archivo = len(grouped_excel_rows)
    total_cedulas_existentes = sum(1 for cedula in grouped_excel_rows if cedula in existing_rows_by_cedula)

    return ExcelImportPreviewResponse(
        total_filas=len(rows),
        total_cedulas_archivo=total_cedulas_archivo,
        total_cedulas_nuevas=total_cedulas_archivo - total_cedulas_existentes,
        total_cedulas_existentes=total_cedulas_existentes,
        total_conflictos=len(conflicts),
        conflictos=conflicts,
    )


@router.post("/import-from-excel", response_model=ExcelImportResultResponse)
def import_data_from_excel(
    confirm_import: bool = Form(...),
    resolutions_json: str = Form(default="[]"),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role.name != "superadministrador":
        raise HTTPException(status_code=403, detail="Solo el superadministrador puede realizar esta operación")

    if not confirm_import:
        raise HTTPException(status_code=400, detail="Confirmación obligatoria para importar el archivo")

    validate_excel_file(file)
    content = file.file.read()
    rows = parse_excel_rows(content)
    grouped_excel_rows = group_excel_rows_by_cedula(rows)
    existing_rows_by_cedula = load_existing_rows_by_cedula(db, list(grouped_excel_rows.keys()))
    conflicts = build_import_conflicts(grouped_excel_rows, existing_rows_by_cedula)
    resolutions_by_cedula = parse_import_resolutions(resolutions_json)

    missing_resolutions = [conflict.cedula for conflict in conflicts if conflict.cedula not in resolutions_by_cedula]
    if missing_resolutions:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "bulk_import_identity_conflicts",
                "message": "Existen conflictos de identidad pendientes por resolver",
                "missing_cedulas": missing_resolutions,
                "conflictos": [conflict.model_dump() for conflict in conflicts],
            },
        )

    catalog_names = {row.nombre for row in db.scalars(select(SituationCatalog).order_by(SituationCatalog.id)).all()}
    strategy_counter: Counter[str] = Counter()
    updated_existing_records = 0
    updated_cedulas: list[str] = []
    resolved_identity_by_cedula: dict[str, PersonalIdentityData] = {}

    for conflict in conflicts:
        existing_identity = conflict.existing_identity
        uploaded_identity = conflict.uploaded_identity
        resolution = resolutions_by_cedula[conflict.cedula]
        resolved_identity = resolve_conflict_identity(
            resolution=resolution,
            existing_identity=existing_identity,
            uploaded_identity=uploaded_identity,
        )

        existing_rows = existing_rows_by_cedula.get(conflict.cedula, [])
        rows_needing_update = [row for row in existing_rows if not identities_match(build_row_identity_data(row), resolved_identity)]
        for row in rows_needing_update:
            row.primer_apellido = resolved_identity.primer_apellido
            row.segundo_apellido = resolved_identity.segundo_apellido
            row.nombres = resolved_identity.nombres

        if rows_needing_update:
            updated_existing_records += len(rows_needing_update)
            updated_cedulas.append(conflict.cedula)

        resolved_identity_by_cedula[conflict.cedula] = resolved_identity
        strategy_counter[resolution.strategy] += 1

    inserted_count = 0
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

        resolved_identity = resolved_identity_by_cedula.get(row["Cédula"], build_excel_identity_data(row))
        db.add(
            SituacionAdministrativa(
                cedula=row["Cédula"],
                primer_apellido=resolved_identity.primer_apellido,
                segundo_apellido=resolved_identity.segundo_apellido,
                nombres=resolved_identity.nombres,
                fecha_solicitud=parse_excel_date(row["Fecha de Solicitud"]),
                fecha_terminacion=parse_excel_date(row["Fecha de Terminación"]) if row.get("Fecha de Terminación") else None,
                situacion_administrativa_especial=situacion_nombre,
                observaciones=row["Observaciones"],
                soportes_faltantes=row["Soportes Faltantes"],
                seguimiento=row["Seguimiento"],
            )
        )
        inserted_count += 1

    conflictos_resueltos = len(conflicts)
    resumen = (
        "Importación incremental completada. "
        f"Filas procesadas: {len(rows)}. "
        f"Registros insertados: {inserted_count}. "
        f"Conflictos resueltos: {conflictos_resueltos}. "
        f"Registros existentes actualizados: {updated_existing_records}. "
        f"Estrategias aplicadas: base_datos={strategy_counter['database']}, archivo={strategy_counter['uploaded']}, manual={strategy_counter['manual']}. "
        f"Cédulas unificadas: {', '.join(updated_cedulas) if updated_cedulas else 'ninguna'}"
    )

    write_audit_log(
        db,
        actor_user_id=current_user.id,
        action="MASS_IMPORT",
        entity="situaciones_administrativas",
        entity_id="excel_import",
        detail=resumen,
    )
    db.commit()

    return ExcelImportResultResponse(
        exitoso=True,
        filas_procesadas=len(rows),
        registros_insertados=inserted_count,
        registros_existentes_actualizados=updated_existing_records,
        conflictos_resueltos=conflictos_resueltos,
        estrategias_aplicadas={
            "database": strategy_counter["database"],
            "uploaded": strategy_counter["uploaded"],
            "manual": strategy_counter["manual"],
        },
        cedulas_unificadas=updated_cedulas,
        resumen=resumen,
    )


