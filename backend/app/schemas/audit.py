from datetime import datetime

from pydantic import BaseModel


class AuditLogResponse(BaseModel):
    id: int
    actor_user_id: int | None
    actor_username: str | None
    action: str
    entity: str
    entity_id: str
    detail: str
    created_at: datetime
