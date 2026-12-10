from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash

from app.auth.models import Role, User
from app.config import get_settings
from app.database import DbSession
from app.errors import ForbiddenError, UnauthorizedError

# Argon2id with the library's recommended parameters.
_password_hash = PasswordHash.recommended()
_ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    return _password_hash.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return _password_hash.verify(password, password_hash)


def create_access_token(user_id: int) -> str:
    """The token only carries who the user is and when it expires; roles are read from the DB."""
    settings = get_settings()
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=_ALGORITHM)


def decode_access_token(token: str) -> int:
    """Returns the user id, or raises 401 if the token is forged, malformed or expired."""
    try:
        payload = jwt.decode(
            token,
            get_settings().jwt_secret,
            algorithms=[_ALGORITHM],  # fixed list: never trust the algorithm named in the token
            options={"require": ["exp", "sub"]},
        )
        return int(payload["sub"])
    except (jwt.PyJWTError, ValueError) as exc:
        raise UnauthorizedError("Session invalide ou expirée. Reconnectez-vous.") from exc


# auto_error=False so a missing header gives our 401 JSON instead of FastAPI's 403.
_bearer = HTTPBearer(auto_error=False)


def get_current_user(
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> User:
    if credentials is None:
        raise UnauthorizedError("Vous devez être connecté.")
    user = db.get(User, decode_access_token(credentials.credentials))
    if user is None:  # account deleted after the token was issued
        raise UnauthorizedError("Session invalide ou expirée. Reconnectez-vous.")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_role(*roles: Role) -> Callable[[User], User]:
    """Dependency factory: 401 without a valid token, 403 when the user's role is not allowed."""

    def check(user: CurrentUser) -> User:
        if user.role not in roles:
            raise ForbiddenError("Vous n'avez pas le droit d'effectuer cette action.")
        return user

    return check


ManagerUser = Annotated[User, Depends(require_role(Role.MANAGER))]
ClientUser = Annotated[User, Depends(require_role(Role.CLIENT))]
PaymentAgentUser = Annotated[User, Depends(require_role(Role.PAYMENT_AGENT))]
TrackingAgentUser = Annotated[User, Depends(require_role(Role.TRACKING_AGENT))]
