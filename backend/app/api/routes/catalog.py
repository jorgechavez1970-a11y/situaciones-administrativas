from fastapi import APIRouter, Depends
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.permission import UserSituationPermission
from app.models.situation_catalog import SituationCatalog
from app.models.user import User

router = APIRouter(prefix="/catalog", tags=["catalog"])


@router.get("/situaciones")
def list_catalog(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = select(SituationCatalog).order_by(SituationCatalog.nombre)

    if current_user.role.name == "usuario":
      query = (
          select(SituationCatalog)
          .join(UserSituationPermission, UserSituationPermission.situacion_id == SituationCatalog.id)
          .where(
              UserSituationPermission.user_id == current_user.id,
              or_(
                  UserSituationPermission.can_view.is_(True),
                  UserSituationPermission.can_create.is_(True),
                  UserSituationPermission.can_update.is_(True),
                  UserSituationPermission.can_delete.is_(True),
              ),
          )
          .order_by(SituationCatalog.nombre)
      )

    rows = db.scalars(query).all()
    return [{"id": row.id, "nombre": row.nombre} for row in rows]
