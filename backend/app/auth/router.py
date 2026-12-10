from datetime import datetime

from fastapi import APIRouter, status

from app.auth import service
from app.auth.models import User
from app.auth.schemas import (
    LoginRequest,
    RegisterRequest,
    ResendCodeRequest,
    TokenResponse,
    UserResponse,
    VerifyEmailRequest,
)
from app.database import DbSession
from app.security import CurrentUser, create_access_token

router = APIRouter(prefix="/auth", tags=["auth"])


def to_response(user: User) -> UserResponse:
    return UserResponse(
        id=user.id,
        first_name=user.first_name,
        last_name=user.last_name,
        email=user.email,
        phone=user.phone,
        role=user.role,
        profil=user.client.profil if user.client else None,
    )


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    responses={
        409: {"description": "Email already used"},
        503: {"description": "The verification email could not be sent"},
    },
)
def register(data: RegisterRequest, db: DbSession) -> UserResponse:
    return to_response(service.register_client(db, data))


@router.post(
    "/login",
    response_model=TokenResponse,
    responses={
        401: {"description": "Invalid email or password"},
        403: {"description": "Email not verified yet"},
    },
)
def login(data: LoginRequest, db: DbSession) -> TokenResponse:
    user = service.authenticate(db, data.email, data.password)
    return TokenResponse(access_token=create_access_token(user.id), user=to_response(user))


@router.post(
    "/verify-email",
    response_model=TokenResponse,
    responses={
        400: {"description": "Wrong or expired code"},
        409: {"description": "Email already verified"},
        429: {"description": "Too many wrong codes"},
    },
)
def verify_email(data: VerifyEmailRequest, db: DbSession) -> TokenResponse:
    user = service.verify_email(db, data.email, data.code, datetime.now())
    return TokenResponse(access_token=create_access_token(user.id), user=to_response(user))


@router.post(
    "/resend-code",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={
        429: {"description": "Asked again less than a minute ago"},
        503: {"description": "The email could not be sent"},
    },
)
def resend_code(data: ResendCodeRequest, db: DbSession) -> None:
    service.resend_code(db, data.email, datetime.now())


@router.get(
    "/me",
    response_model=UserResponse,
    responses={401: {"description": "Missing, invalid or expired token"}},
)
def me(user: CurrentUser) -> UserResponse:
    return to_response(user)
