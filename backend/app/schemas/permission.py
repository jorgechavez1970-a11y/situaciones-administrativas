from pydantic import BaseModel, Field


class PermissionItem(BaseModel):
    situacion_id: int
    can_view: bool
    can_create: bool
    can_update: bool
    can_delete: bool


class PermissionAssignRequest(BaseModel):
    permissions: list[PermissionItem] = Field(min_length=1)
