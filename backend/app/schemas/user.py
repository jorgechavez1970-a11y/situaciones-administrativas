from pydantic import BaseModel, Field


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=120)
    role: str = Field(min_length=3, max_length=30)
    password: str = Field(min_length=8, max_length=128)


class UserResponse(BaseModel):
    id: int
    username: str
    role: str
    is_active: bool


class UserSummary(BaseModel):
    id: int
    username: str
    role: str
    is_active: bool


class UserActiveToggle(BaseModel):
    is_active: bool


class UserRoleUpdate(BaseModel):
    role: str = Field(min_length=3, max_length=30)


class UserPasswordChange(BaseModel):
    current_password: str = Field(min_length=8, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_new_password: str = Field(min_length=8, max_length=128)


class UserPasswordUpdate(BaseModel):
    new_password: str = Field(min_length=8, max_length=128)

