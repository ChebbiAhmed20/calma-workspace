from fastapi import APIRouter, status

from app.auth import service
from app.auth.models import User
from app.auth.schemas import RegisterRequest, UserResponse
from app.database import DbSession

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
    responses={409: {"description": "Email already used"}},
)
def register(data: RegisterRequest, db: DbSession) -> UserResponse:
    return to_response(service.register_client(db, data))
