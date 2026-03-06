from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class SituationCatalog(Base):
    __tablename__ = "situaciones_catalogo"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    nombre: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)

    situaciones = relationship("SituacionAdministrativa", back_populates="situacion_catalogo")
