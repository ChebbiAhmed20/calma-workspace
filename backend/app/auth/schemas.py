from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints

from app.auth.models import Profil, Role

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
Phone = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=20, pattern=r"^\+?[0-9 ]+$")
]


class RegisterRequest(BaseModel):
    # forbid: a visitor cannot send "role" (or anything else) to escalate privileges.
    model_config = ConfigDict(extra="forbid")

    first_name: Name
    last_name: Name
    email: Annotated[EmailStr, Field(max_length=100)]
    password: Annotated[str, Field(min_length=8, max_length=128)]
    phone: Phone | None = None
    profil: Profil


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: Annotated[str, Field(min_length=1, max_length=128)]


class VerifyEmailRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    code: Annotated[str, StringConstraints(pattern=r"^[0-9]{6}$")]


class ResendCodeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr


class UserResponse(BaseModel):
    id: int
    first_name: str
    last_name: str
    email: str
    phone: str | None
    role: Role
    profil: Profil | None


class TokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserResponse
