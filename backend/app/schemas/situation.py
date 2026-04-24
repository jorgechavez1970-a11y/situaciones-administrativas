from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.services.date_utils import business_today
from app.services.situation_normalizer import canonicalize_situacion


class PersonalIdentityData(BaseModel):
    primer_apellido: str = Field(min_length=1, max_length=100)
    segundo_apellido: str | None = Field(default=None, max_length=100)
    nombres: str = Field(min_length=1, max_length=150)

    @field_validator("primer_apellido", "nombres")
    @classmethod
    def validate_required_identity_text(cls, value: str) -> str:
        normalized = " ".join(value.strip().split())
        if not normalized:
            raise ValueError("El campo es obligatorio")
        return normalized

    @field_validator("segundo_apellido")
    @classmethod
    def normalize_optional_identity_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = " ".join(value.strip().split())
        return normalized or None


class SituationBase(BaseModel):
    cedula: str
    primer_apellido: str = Field(min_length=1, max_length=100)
    segundo_apellido: str | None = Field(default=None, max_length=100)
    nombres: str = Field(min_length=1, max_length=150)
    fecha_solicitud: date
    fecha_terminacion: date | None = None
    situacion_administrativa_especial: str = Field(min_length=1, max_length=80)
    observaciones: str = Field(min_length=1)
    soportes_faltantes: str = Field(min_length=1)
    seguimiento: str = Field(min_length=1)

    @field_validator("cedula")
    @classmethod
    def validate_cedula(cls, value: str) -> str:
        normalized = value.strip()
        if len(normalized) < 5:
            raise ValueError("La cédula debe tener al menos 5 dígitos")
        if len(normalized) > 20:
            raise ValueError("La cédula no puede tener más de 20 dígitos")
        if not normalized.isdigit():
            raise ValueError("La cédula debe contener únicamente dígitos")
        return normalized

    @field_validator("situacion_administrativa_especial")
    @classmethod
    def validate_situacion(cls, value: str) -> str:
        return canonicalize_situacion(value)


class SituationCreate(SituationBase):
    confirmar_unificacion_datos_personales: bool = False
    estrategia_unificacion_datos_personales: Literal["existing", "requested"] | None = None

    @field_validator("fecha_solicitud")
    @classmethod
    def validate_fecha_not_future(cls, value: date) -> date:
        if value > business_today():
            raise ValueError("La fecha de solicitud no puede ser posterior a la fecha actual")
        return value


class SituationUpdate(BaseModel):
    primer_apellido: str = Field(min_length=1, max_length=100)
    segundo_apellido: str | None = Field(default=None, max_length=100)
    nombres: str = Field(min_length=1, max_length=150)
    fecha_solicitud: date
    fecha_terminacion: date | None = None
    situacion_administrativa_especial: str = Field(min_length=1, max_length=80)
    observaciones: str = Field(min_length=1)
    soportes_faltantes: str = Field(min_length=1)
    seguimiento: str = Field(min_length=1)
    motivo: str = Field(min_length=3, max_length=255)

    @field_validator("situacion_administrativa_especial")
    @classmethod
    def validate_situacion(cls, value: str) -> str:
        return canonicalize_situacion(value)

    @field_validator("fecha_solicitud")
    @classmethod
    def validate_fecha_not_future(cls, value: date) -> date:
        if value > business_today():
            raise ValueError("La fecha de solicitud no puede ser posterior a la fecha actual")
        return value


class SituationResponse(SituationBase):
    id: int
    situacion_administrativa_especial: str


class CedulaBatchRequest(BaseModel):
    cedulas: list[str] = Field(min_length=1)

    @field_validator("cedulas")
    @classmethod
    def validate_cedulas(cls, value: list[str]) -> list[str]:
        cleaned = []
        for cedula in value:
            normalized = cedula.strip()
            if not normalized.isdigit():
                raise ValueError("Todas las cédulas deben contener únicamente dígitos")
            cleaned.append(normalized)
        return cleaned


class SituationDeleteRequest(BaseModel):
    motivo: str = Field(min_length=3, max_length=255)


class CedulasExcelSearchResponse(BaseModel):
    encontrados: list[SituationResponse]
    no_encontrados: list[str]


class ExcelImportConflictPreview(BaseModel):
    cedula: str
    uploaded_rows_count: int
    existing_records_count: int
    existing_variants_count: int
    existing_identity: PersonalIdentityData
    uploaded_identity: PersonalIdentityData


class ExcelImportPreviewResponse(BaseModel):
    total_filas: int
    total_cedulas_archivo: int
    total_cedulas_nuevas: int
    total_cedulas_existentes: int
    total_conflictos: int
    conflictos: list[ExcelImportConflictPreview]


class ExcelImportResolution(BaseModel):
    cedula: str
    strategy: Literal["database", "uploaded", "manual"]
    primer_apellido: str | None = Field(default=None, max_length=100)
    segundo_apellido: str | None = Field(default=None, max_length=100)
    nombres: str | None = Field(default=None, max_length=150)

    @model_validator(mode="after")
    def validate_manual_fields(self) -> "ExcelImportResolution":
        if self.strategy != "manual":
            return self

        required_values = [self.primer_apellido, self.nombres]
        if any(value is None or not str(value).strip() for value in required_values):
            raise ValueError("La resolución manual exige primer apellido y nombres")

        self.primer_apellido = " ".join(str(self.primer_apellido).strip().split())
        self.nombres = " ".join(str(self.nombres).strip().split())
        self.segundo_apellido = " ".join(str(self.segundo_apellido or "").strip().split()) or None
        return self


class ExcelImportResultResponse(BaseModel):
    exitoso: bool
    filas_procesadas: int
    registros_insertados: int
    registros_existentes_actualizados: int
    conflictos_resueltos: int
    estrategias_aplicadas: dict[str, int]
    cedulas_unificadas: list[str]
    resumen: str
