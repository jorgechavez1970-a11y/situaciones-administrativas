from __future__ import annotations

from datetime import date, datetime
from io import BytesIO

from fastapi import HTTPException, UploadFile, status
from openpyxl import load_workbook

from app.services.constants import EXCEL_HEADERS
from app.services.date_utils import business_today


def validate_excel_file(upload: UploadFile) -> None:
    valid_mime_types = {
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-excel",
    }
    if upload.content_type not in valid_mime_types:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Formato de archivo inválido. Use un archivo Excel .xlsx",
        )


def parse_excel_rows(content: bytes) -> list[dict[str, str]]:
    workbook = load_workbook(filename=BytesIO(content), read_only=True, data_only=True)
    ws = workbook.active

    rows = list(ws.iter_rows(min_row=1, values_only=True))
    if not rows:
        raise HTTPException(status_code=400, detail="El archivo Excel está vacío")

    headers = [str(value).strip() if value is not None else "" for value in rows[0]]
    headers_with_optional = EXCEL_HEADERS
    headers_with_optional_legacy = [
        "Cédula",
        "Primer Apellido",
        "Segundo Apellido",
        "Nombres",
        "Fecha de Solicitud",
        "Fecha de Terminación",
        "Situación Administrativa Especial",
        "Observaciones",
        "Soportes Faltantes",
        "Seguimiento",
    ]
    headers_without_optional = [header for header in EXCEL_HEADERS if header != "Fecha de Terminación"]
    has_optional_end_date = "Fecha de Terminación" in headers

    if headers not in (headers_with_optional, headers_with_optional_legacy, headers_without_optional):
        raise HTTPException(
            status_code=400,
            detail="Encabezados inválidos. El archivo debe coincidir exactamente con la plantilla oficial",
        )

    parsed: list[dict[str, str]] = []
    cedula_identity_map: dict[str, tuple[str, str, str, int]] = {}

    def normalize_identity_value(value: str) -> str:
        return " ".join(str(value or "").strip().split()).casefold()

    def normalize_excel_date_value(raw_value: object) -> str:
        if raw_value is None:
            return ""
        if isinstance(raw_value, datetime):
            return raw_value.date().isoformat()
        if isinstance(raw_value, date):
            return raw_value.isoformat()
        return str(raw_value).strip()

    for index, row in enumerate(rows[1:], start=2):
        effective_headers = headers if has_optional_end_date else headers_without_optional
        values = ["" if value is None else str(value).strip() for value in row]
        if len(values) < len(effective_headers):
            values.extend([""] * (len(effective_headers) - len(values)))

        if all(not v for v in values):
            continue

        row_padded = list(row)
        if len(row_padded) < len(effective_headers):
            row_padded.extend([None] * (len(effective_headers) - len(row_padded)))

        row_dict: dict[str, str] = {}
        for header, raw_value in zip(effective_headers, row_padded, strict=True):
            if header in {"Fecha de Solicitud", "Fecha de Terminación"}:
                row_dict[header] = normalize_excel_date_value(raw_value)
            else:
                row_dict[header] = "" if raw_value is None else str(raw_value).strip()

        if not has_optional_end_date:
            row_dict["Fecha de Terminación"] = ""

        for key, value in row_dict.items():
            if key in {"Fecha de Terminación", "Segundo Apellido"}:
                continue
            if not value:
                raise HTTPException(status_code=400, detail=f"Fila {index}: el campo '{key}' es obligatorio")

        if not row_dict["Cédula"].isdigit():
            raise HTTPException(status_code=400, detail=f"Fila {index}: la cédula debe ser numérica")

        try:
            parsed_date = parse_excel_date(row_dict["Fecha de Solicitud"])
        except HTTPException:
            raise HTTPException(status_code=400, detail=f"Fila {index}: fecha inválida en 'Fecha de Solicitud'")

        if parsed_date > business_today():
            raise HTTPException(
                status_code=400,
                detail=f"Fila {index}: la Fecha de Solicitud no puede ser posterior a la fecha actual",
            )

        if row_dict["Fecha de Terminación"]:
            try:
                parsed_end_date = parse_excel_date(row_dict["Fecha de Terminación"])
            except HTTPException:
                raise HTTPException(status_code=400, detail=f"Fila {index}: fecha inválida en 'Fecha de Terminación'")

            if parsed_end_date > business_today():
                raise HTTPException(
                    status_code=400,
                    detail=f"Fila {index}: la Fecha de Terminación no puede ser posterior a la fecha actual",
                )

        cedula = row_dict["Cédula"]
        current_identity = (
            normalize_identity_value(row_dict["Primer Apellido"]),
            normalize_identity_value(row_dict["Segundo Apellido"]),
            normalize_identity_value(row_dict["Nombres"]),
        )
        if cedula in cedula_identity_map:
            stored_primer, stored_segundo, stored_nombres, first_row = cedula_identity_map[cedula]
            if current_identity != (stored_primer, stored_segundo, stored_nombres):
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Fila {index}: la cédula {cedula} tiene nombres/apellidos distintos "
                        f"a los reportados previamente en la fila {first_row}"
                    ),
                )
        else:
            cedula_identity_map[cedula] = (*current_identity, index)

        row_dict["__excel_row__"] = str(index)
        parsed.append(row_dict)

    return parsed


def parse_excel_date(value: str) -> datetime.date:
    formats = ["%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y"]
    for fmt in formats:
        try:
            return datetime.strptime(value, fmt).date()
        except ValueError:
            continue
    raise HTTPException(status_code=400, detail=f"Fecha inválida: {value}")
