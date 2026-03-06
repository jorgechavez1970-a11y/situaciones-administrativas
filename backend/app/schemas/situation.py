from datetime import date

from pydantic import BaseModel, Field, field_validator
from app.services.situation_normalizer import canonicalize_situacion
from app.services.date_utils import business_today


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

    @field_validator("fecha_solicitud")
    @classmethod
    def validate_fecha_not_future(cls, value: date) -> date:
        if value > business_today():
            raise ValueError("La fecha de solicitud no puede ser posterior a la fecha actual")
        return value

    @field_validator("fecha_terminacion")
    @classmethod
    def validate_fecha_terminacion_not_future(cls, value: date | None) -> date | None:
        if value is not None and value > business_today():
            raise ValueError("La fecha de terminación no puede ser posterior a la fecha actual")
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

    @field_validator("fecha_terminacion")
    @classmethod
    def validate_fecha_terminacion_not_future(cls, value: date | None) -> date | None:
        if value is not None and value > business_today():
            raise ValueError("La fecha de terminación no puede ser posterior a la fecha actual")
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


class CedulasExcelSearchResponse(BaseModel):
    encontrados: list[SituationResponse]
    no_encontrados: list[str]
