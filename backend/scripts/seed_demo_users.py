from sqlalchemy import select

from app.core.security import get_password_hash
from app.db.base import *  # noqa: F401,F403
from app.db.session import SessionLocal, engine
from app.models.base import Base
from app.models.permission import UserSituationPermission
from app.models.role import Role
from app.models.situation_catalog import SituationCatalog
from app.models.user import User
from app.services.bootstrap import bootstrap_catalogs_and_roles


def upsert_user(db, username: str, password: str, role_name: str) -> User:
    role = db.scalar(select(Role).where(Role.name == role_name))
    if not role:
        raise RuntimeError(f"Rol no encontrado: {role_name}")

    user = db.scalar(select(User).where(User.username == username))
    if user:
        user.password_hash = get_password_hash(password)
        user.role_id = role.id
        user.is_active = True
        return user

    user = User(
        username=username,
        password_hash=get_password_hash(password),
        role_id=role.id,
        is_active=True,
    )
    db.add(user)
    db.flush()
    return user


def assign_full_permissions_to_all_situations(db, user: User) -> None:
    db.query(UserSituationPermission).filter(UserSituationPermission.user_id == user.id).delete()
    situaciones = db.scalars(select(SituationCatalog)).all()
    for situacion in situaciones:
        db.add(
            UserSituationPermission(
                user_id=user.id,
                situacion_id=situacion.id,
                can_view=True,
                can_create=True,
                can_update=True,
                can_delete=True,
            )
        )


def assign_readonly_permissions_to_all_situations(db, user: User) -> None:
    db.query(UserSituationPermission).filter(UserSituationPermission.user_id == user.id).delete()
    situaciones = db.scalars(select(SituationCatalog)).all()
    for situacion in situaciones:
        db.add(
            UserSituationPermission(
                user_id=user.id,
                situacion_id=situacion.id,
                can_view=True,
                can_create=False,
                can_update=False,
                can_delete=False,
            )
        )


def main() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        bootstrap_catalogs_and_roles(db)
        db.flush()

        admin = upsert_user(db, "admin_demo", "AdminDemo123!", "administrador")
        user = upsert_user(db, "usuario_demo", "UsuarioDemo123!", "usuario")

        assign_full_permissions_to_all_situations(db, admin)
        assign_readonly_permissions_to_all_situations(db, user)

        db.commit()
        print("Usuarios demo creados/actualizados correctamente:")
        print("- admin_demo / AdminDemo123! (administrador)")
        print("- usuario_demo / UsuarioDemo123! (usuario)")
    finally:
        db.close()


if __name__ == "__main__":
    main()
