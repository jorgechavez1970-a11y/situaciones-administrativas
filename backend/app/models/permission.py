from sqlalchemy import Boolean, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class UserSituationPermission(Base):
    __tablename__ = "user_situation_permissions"
    __table_args__ = (
        UniqueConstraint("user_id", "situacion_id", name="uq_user_situation_permission"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    situacion_id: Mapped[int] = mapped_column(ForeignKey("situaciones_catalogo.id", ondelete="CASCADE"), nullable=False)
    can_view: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    can_create: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    can_update: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    can_delete: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")

    user = relationship("User", back_populates="permissions")
    situacion = relationship("SituationCatalog")
