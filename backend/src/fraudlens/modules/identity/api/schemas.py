from pydantic import EmailStr, Field

from fraudlens.shared.api.schemas import ApiModel
from fraudlens.shared.domain.actor import Role


class UserOut(ApiModel):
    id: str
    email: str
    name: str
    organization: str
    role: Role


class LoginIn(ApiModel):
    email: EmailStr
    password: str


class LoginOut(ApiModel):
    token: str
    user: UserOut


class UserUpdateIn(ApiModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    organization: str | None = Field(default=None, max_length=200)


class UserRoleUpdateIn(ApiModel):
    role: Role
