import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user, require_roles
from app.core.security import get_password_hash, verify_password
from app.db.session import get_db
from app.models.permission import UserSituationPermission
from app.models.role import Role
from app.models.user import User
from app.schemas.user import (
    UserActiveToggle,
    UserCreate,
    UserPasswordChange,
    UserPasswordUpdate,
    UserResponse,
    UserRoleUpdate,
    UserSummary,
)
from app.services.audit import write_audit_log

router = APIRouter(prefix="/users", tags=["users"])


def is_strong_password(password: str) -> bool:
    has_upper = re.search(r"[A-Z]", password) is not None
    has_lower = re.search(r"[a-z]", password) is not None
    has_digit = re.search(r"\d", password) is not None
    has_symbol = re.search(r"[^A-Za-z0-9]", password) is not None
    return has_upper and has_lower and has_digit and has_symbol


@router.post("", response_model=UserResponse)
def create_user(
    payload: UserCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("superadministrador")),
):
    existing = db.scalar(select(User).where(User.username == payload.username))
    if existing:
        raise HTTPException(status_code=409, detail="El nombre de usuario ya existe")

    requested_role = payload.role.strip().lower()
    if requested_role == "superadministrador":
        raise HTTPException(
            status_code=403,
            detail="No se permite crear usuarios superadministrador desde esta operación",
        )

    if not is_strong_password(payload.password):
        raise HTTPException(
            status_code=400,
            detail="La contraseña debe incluir mayúscula, minúscula, número y símbolo",
        )

    role = db.scalar(select(Role).where(Role.name == requested_role))
    if not role:
        raise HTTPException(status_code=400, detail="Rol inválido")

    user = User(
        username=payload.username,
        password_hash=get_password_hash(payload.password),
        role_id=role.id,
        is_active=True,
        force_password_change=role.name in {"usuario", "administrador"},
    )
    db.add(user)
    db.flush()
    write_audit_log(
        db,
        actor_user_id=current_user.id,
        action="INSERT",
        entity="users",
        entity_id=str(user.id),
        detail=f"Creación de usuario {user.username} con rol {role.name}",
    )
    db.commit()
    db.refresh(user)

    return UserResponse(id=user.id, username=user.username, role=role.name, is_active=user.is_active)


@router.patch("/{user_id}/password-reset")
def update_user_password(
    user_id: int,
    payload: UserPasswordUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("superadministrador")),
):
    user = db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")

    if not is_strong_password(payload.new_password):
        raise HTTPException(
            status_code=400,
            detail="La contraseña debe incluir mayúscula, minúscula, número y símbolo",
        )

    user.password_hash = get_password_hash(payload.new_password)
    user.force_password_change = True
    write_audit_log(
        db,
        actor_user_id=current_user.id,
        action="UPDATE",
        entity="users",
        entity_id=str(user.id),
        detail=f"Actualización de contraseña para usuario {user.username}",
    )
    db.commit()

    return {"message": "Contraseña actualizada"}


@router.get("", response_model=list[UserSummary])
def list_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role.name not in {"superadministrador", "administrador"}:
        raise HTTPException(status_code=403, detail="No autorizado")

    users = db.scalars(select(User).options(joinedload(User.role)).order_by(User.username)).all()
    return [
        UserSummary(
            id=user.id,
            username=user.username,
            role=user.role.name,
            is_active=user.is_active,
        )
        for user in users
    ]


@router.patch("/{user_id}/active")
def toggle_user_active(
    user_id: int,
    payload: UserActiveToggle,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("superadministrador")),
):
    user = db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if user.id == current_user.id:
        raise HTTPException(status_code=400, detail="No puede cambiar el estado de su propio usuario")

    user.is_active = payload.is_active

    write_audit_log(
        db,
        actor_user_id=current_user.id,
        action="UPDATE",
        entity="users",
        entity_id=str(user.id),
        detail=f"Cambio de estado de usuario {user.username} a {'activo' if payload.is_active else 'inactivo'}",
    )

    db.commit()
    if not payload.is_active:
        db.query(UserSituationPermission).filter(UserSituationPermission.user_id == user.id).delete()
        db.commit()
    return {"message": "Estado actualizado", "is_active": payload.is_active}


@router.patch("/{user_id}/role")
def update_user_role(
    user_id: int,
    payload: UserRoleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("superadministrador")),
):
    user = db.scalar(select(User).options(joinedload(User.role)).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if user.id == current_user.id:
        raise HTTPException(status_code=400, detail="No puede cambiar el rol de su propio usuario")

    requested_role = payload.role.strip().lower()
    if requested_role == "superadministrador":
        raise HTTPException(status_code=403, detail="No se permite asignar rol superadministrador desde esta operación")

    role = db.scalar(select(Role).where(Role.name == requested_role))
    if not role:
        raise HTTPException(status_code=400, detail="Rol inválido")

    previous_role = user.role.name
    if previous_role == role.name:
        return {"message": "Rol sin cambios", "role": role.name}

    user.role_id = role.id
    write_audit_log(
        db,
        actor_user_id=current_user.id,
        action="UPDATE",
        entity="users",
        entity_id=str(user.id),
        detail=f"Cambio de rol de usuario {user.username}: {previous_role} -> {role.name}",
    )
    db.commit()
    return {"message": "Rol actualizado", "role": role.name}


@router.patch("/me/password")
def change_my_password(
    payload: UserPasswordChange,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.current_password != payload.current_password.strip():
        raise HTTPException(status_code=400, detail="La contraseña anterior no puede iniciar ni terminar con espacios")

    if payload.new_password != payload.new_password.strip() or payload.confirm_new_password != payload.confirm_new_password.strip():
        raise HTTPException(status_code=400, detail="La nueva contraseña no puede iniciar ni terminar con espacios")

    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="La contraseña anterior es incorrecta")

    if payload.new_password != payload.confirm_new_password:
        raise HTTPException(status_code=400, detail="La nueva contraseña y su confirmación deben coincidir")

    if not is_strong_password(payload.new_password):
        raise HTTPException(
            status_code=400,
            detail="La nueva contraseña debe incluir mayúscula, minúscula, número y símbolo",
        )

    if payload.current_password == payload.new_password:
        raise HTTPException(status_code=400, detail="La nueva contraseña debe ser diferente a la anterior")

    current_user.password_hash = get_password_hash(payload.new_password)
    current_user.force_password_change = False
    write_audit_log(
        db,
        actor_user_id=current_user.id,
        action="UPDATE",
        entity="users",
        entity_id=str(current_user.id),
        detail=f"Cambio de contraseña de usuario {current_user.username}",
    )
    db.commit()
    return {"message": "Contraseña actualizada"}


@router.delete("/{user_id}")
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("superadministrador")),
):
    user = db.scalar(select(User).options(joinedload(User.role)).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if user.id == current_user.id:
        raise HTTPException(status_code=400, detail="No puede eliminar su propio usuario")
    if user.role.name == "superadministrador":
        raise HTTPException(status_code=400, detail="No se permite eliminar usuarios superadministradores")

    username = user.username
    deleted_user_id = user.id
    db.delete(user)
    write_audit_log(
        db,
        actor_user_id=current_user.id,
        action="DELETE",
        entity="users",
        entity_id=str(deleted_user_id),
        detail=f"Eliminación de usuario {username}",
    )
    db.commit()
    return {"message": f"Usuario {username} eliminado"}
