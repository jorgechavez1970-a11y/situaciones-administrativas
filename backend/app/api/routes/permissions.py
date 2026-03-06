from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.permission import UserSituationPermission
from app.models.situation_catalog import SituationCatalog
from app.models.user import User
from app.schemas.permission import PermissionAssignRequest
from app.services.audit import write_audit_log

router = APIRouter(prefix="/permissions", tags=["permissions"])


@router.put("/users/{user_id}")
def assign_permissions(
    user_id: int,
    payload: PermissionAssignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role.name != "administrador":
        raise HTTPException(status_code=403, detail="No autorizado")

    target_user = db.scalar(select(User).options(joinedload(User.role)).where(User.id == user_id))
    if not target_user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")

    if target_user.role.name != "usuario":
        raise HTTPException(status_code=403, detail="Administrador solo puede asignar permisos a usuarios")

    catalog_ids = {
        row.id
        for row in db.scalars(select(SituationCatalog).where(SituationCatalog.id.in_([p.situacion_id for p in payload.permissions]))).all()
    }
    for item in payload.permissions:
        if item.situacion_id not in catalog_ids:
            raise HTTPException(status_code=400, detail=f"Situación inválida: {item.situacion_id}")

    db.execute(delete(UserSituationPermission).where(UserSituationPermission.user_id == user_id))
    for item in payload.permissions:
        db.add(
            UserSituationPermission(
                user_id=user_id,
                situacion_id=item.situacion_id,
                can_view=item.can_view,
                can_create=item.can_create,
                can_update=item.can_update,
                can_delete=item.can_delete,
            )
        )

    write_audit_log(
        db,
        actor_user_id=current_user.id,
        action="UPDATE",
        entity="user_situation_permissions",
        entity_id=str(user_id),
        detail=f"Actualización de permisos por Situación Administrativa Especial para usuario {target_user.username}",
    )
    db.commit()
    return {"message": "Permisos actualizados"}


@router.get("/users/{user_id}")
def get_permissions(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role.name != "administrador" and current_user.id != user_id:
        raise HTTPException(status_code=403, detail="No autorizado")

    perms = db.scalars(
        select(UserSituationPermission).where(UserSituationPermission.user_id == user_id)
    ).all()
    return [
        {
            "situacion_id": p.situacion_id,
            "can_view": p.can_view,
            "can_create": p.can_create,
            "can_update": p.can_update,
            "can_delete": p.can_delete,
        }
        for p in perms
    ]


@router.get("/me")
def get_my_permissions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    perms = db.scalars(
        select(UserSituationPermission).where(UserSituationPermission.user_id == current_user.id)
    ).all()
    return [
        {
            "situacion_id": p.situacion_id,
            "can_view": p.can_view,
            "can_create": p.can_create,
            "can_update": p.can_update,
            "can_delete": p.can_delete,
        }
        for p in perms
    ]
