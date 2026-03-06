from datetime import date

from sqlalchemy import Date, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class SituacionAdministrativa(Base):
    __tablename__ = "situaciones_administrativas"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    cedula: Mapped[str] = mapped_column("Cédula", String(20), nullable=False, index=True)
    primer_apellido: Mapped[str] = mapped_column("Primer Apellido", String(100), nullable=False)
    segundo_apellido: Mapped[str | None] = mapped_column("Segundo Apellido", String(100), nullable=True)
    nombres: Mapped[str] = mapped_column("Nombres", String(150), nullable=False)
    fecha_solicitud: Mapped[date] = mapped_column("Fecha de Solicitud", Date, nullable=False)
    fecha_terminacion: Mapped[date | None] = mapped_column("Fecha de Terminación", Date, nullable=True)
    situacion_administrativa_especial: Mapped[str] = mapped_column(
        "Situación Administrativa Especial",
        String(80),
        ForeignKey("situaciones_catalogo.nombre", ondelete="RESTRICT"),
        nullable=False,
    )
    observaciones: Mapped[str] = mapped_column("Observaciones", Text, nullable=False)
    soportes_faltantes: Mapped[str] = mapped_column("Soportes Faltantes", Text, nullable=False)
    seguimiento: Mapped[str] = mapped_column("Seguimiento", Text, nullable=False)

    situacion_catalogo = relationship("SituationCatalog", back_populates="situaciones")
