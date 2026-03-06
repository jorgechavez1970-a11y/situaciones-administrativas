from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.permission import UserSituationPermission
from app.models.situation_catalog import SituationCatalog
from app.models.user import User


ROLE_SUPERADMIN = "superadministrador"
ROLE_ADMIN = "administrador"
ROLE_USER = "usuario"


def has_action_permission(
    db: Session,
    user: User,
    situacion_nombre: str,
    action: str,
) -> bool:
    if user.role.name in {ROLE_SUPERADMIN, ROLE_ADMIN}:
        return True

    situacion_id = db.scalar(
        select(SituationCatalog.id).where(SituationCatalog.nombre == situacion_nombre)
    )
    if not situacion_id:
        return False

    permission = db.scalar(
        select(UserSituationPermission).where(
            UserSituationPermission.user_id == user.id,
            UserSituationPermission.situacion_id == situacion_id,
        )
    )
    if not permission:
        return False

    if action == "view":
        return permission.can_view
    if action == "create":
        return permission.can_create
    if action == "update":
        return permission.can_update
    if action == "delete":
        return permission.can_delete
    return False


def allowed_situaciones_for_view(db: Session, user: User) -> set[str]:
    if user.role.name in {ROLE_SUPERADMIN, ROLE_ADMIN}:
        return set()

    rows = db.execute(
        select(SituationCatalog.nombre).join(
            UserSituationPermission,
            UserSituationPermission.situacion_id == SituationCatalog.id,
        ).where(
            UserSituationPermission.user_id == user.id,
            UserSituationPermission.can_view.is_(True),
        )
    ).all()
    return {row[0] for row in rows}
