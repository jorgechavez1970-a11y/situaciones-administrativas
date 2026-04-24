from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import get_password_hash
from app.models.role import Role
from app.models.situation_catalog import SituationCatalog
from app.models.user import User
from app.services.constants import SITUACIONES_PERMITIDAS


ROLES = ["usuario", "administrador", "superadministrador"]


def bootstrap_catalogs_and_roles(db: Session) -> None:
    existing_roles = {role.name for role in db.scalars(select(Role)).all()}
    for role_name in ROLES:
        if role_name not in existing_roles:
            db.add(Role(name=role_name))

    existing_catalog = {item.nombre for item in db.scalars(select(SituationCatalog)).all()}
    for situacion in SITUACIONES_PERMITIDAS:
        if situacion not in existing_catalog:
            db.add(SituationCatalog(nombre=situacion))

    db.flush()

    settings = get_settings()
    bootstrap_credentials = settings.bootstrap_superadmin_credentials
    existing_superadmin = db.scalar(
        select(User).join(Role, User.role_id == Role.id).where(Role.name == "superadministrador")
    )
    if not existing_superadmin and bootstrap_credentials:
        superadmin_role = db.scalar(select(Role).where(Role.name == "superadministrador"))
        username, password = bootstrap_credentials
        db.add(
            User(
                username=username,
                password_hash=get_password_hash(password),
                role_id=superadmin_role.id,
                is_active=True,
                force_password_change=False,
            )
        )

