"""Room photos: the manager uploads an image file; the backend checks it and keeps it on disk.

No database (the session is a mock) and no real upload folder (a temporary one per test).
"""

from collections.abc import Iterator
from decimal import Decimal
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from app.auth.models import Role, User
from app.config import get_settings
from app.main import app
from app.rooms.models import Salle, SalleType
from app.rooms.photos import URL_PREFIX
from app.security import get_current_user

PHOTO = "/api/v1/salles/3/photo"
JPEG = b"\xff\xd8\xff\xe0" + b"0" * 100
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 100
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"0" * 100


@pytest.fixture(autouse=True)
def uploads(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[Path]:
    monkeypatch.setenv("UPLOAD_DIR", str(tmp_path))
    get_settings.cache_clear()
    yield tmp_path / "salles"
    get_settings.cache_clear()


def login_as(role: Role) -> None:
    user = User(id=7, email="x@calma.tn", first_name="A", last_name="B", role=role)
    app.dependency_overrides[get_current_user] = lambda: user


@pytest.fixture
def room(db: MagicMock) -> Salle:
    salle = Salle(
        id=3,
        name="Salle Atlas",
        type=SalleType.MEETING,
        capacity=8,
        hourly_rate=Decimal("15.50"),
        daily_rate=Decimal("100.00"),
        equipment=[],
        photo_url=None,
    )
    db.get.return_value = salle
    return salle


def upload(client: TestClient, data: bytes, name: str = "atlas.jpg"):
    return client.post(PHOTO, files={"photo": (name, data, "image/jpeg")})


@pytest.mark.parametrize(("data", "ext"), [(JPEG, "jpg"), (PNG, "png"), (WEBP, "webp")])
def test_manager_uploads_a_photo(
    client: TestClient, db: MagicMock, room: Salle, uploads: Path, data: bytes, ext: str
) -> None:
    login_as(Role.MANAGER)

    response = upload(client, data)

    assert response.status_code == 200
    url = response.json()["photo_url"]
    assert url.startswith(URL_PREFIX) and url.endswith(f".{ext}")
    saved = uploads / url.removeprefix(URL_PREFIX)
    assert saved.read_bytes() == data
    db.commit.assert_called_once()


def test_the_name_sent_by_the_browser_is_never_used(client: TestClient, room: Salle) -> None:
    login_as(Role.MANAGER)
    url = upload(client, JPEG, name="../../evil.jpg").json()["photo_url"]
    assert "evil" not in url and ".." not in url


def test_a_new_photo_replaces_and_deletes_the_old_file(
    client: TestClient, room: Salle, uploads: Path
) -> None:
    login_as(Role.MANAGER)
    first = upload(client, JPEG).json()["photo_url"]
    second = upload(client, PNG).json()["photo_url"]

    assert first != second
    assert [p.name for p in uploads.iterdir()] == [second.removeprefix(URL_PREFIX)]


def test_remove_photo(client: TestClient, room: Salle, uploads: Path) -> None:
    login_as(Role.MANAGER)
    upload(client, JPEG)

    response = client.delete(PHOTO)

    assert response.status_code == 200
    assert response.json()["photo_url"] is None
    assert list(uploads.iterdir()) == []


def test_deleting_the_room_deletes_its_photo(
    client: TestClient, room: Salle, uploads: Path
) -> None:
    login_as(Role.MANAGER)
    upload(client, JPEG)

    assert client.delete("/api/v1/salles/3").status_code == 204
    assert list(uploads.iterdir()) == []


def test_room_with_reservations_keeps_its_photo(
    client: TestClient, db: MagicMock, room: Salle, uploads: Path
) -> None:
    login_as(Role.MANAGER)
    upload(client, JPEG)
    db.commit.side_effect = IntegrityError("DELETE", {}, Exception("foreign key constraint fails"))

    assert client.delete("/api/v1/salles/3").status_code == 409
    assert len(list(uploads.iterdir())) == 1


@pytest.mark.parametrize(
    "data",
    [b"GIF89a" + b"0" * 100, b"<svg xmlns='http://www.w3.org/2000/svg'/>", b"%PDF-1.7", b""],
)
def test_only_jpeg_png_webp_images(
    client: TestClient, db: MagicMock, room: Salle, data: bytes
) -> None:
    login_as(Role.MANAGER)

    response = upload(client, data)

    assert response.status_code == 422
    assert "JPEG, PNG ou WebP" in response.json()["detail"]
    db.commit.assert_not_called()


def test_photo_over_5_mb_is_refused(
    client: TestClient, db: MagicMock, room: Salle, uploads: Path
) -> None:
    login_as(Role.MANAGER)

    response = upload(client, JPEG + b"0" * (5 * 1024 * 1024))

    assert response.status_code == 422
    assert "5 Mo" in response.json()["detail"]
    assert not uploads.exists() or list(uploads.iterdir()) == []


def test_missing_file_is_422(client: TestClient, room: Salle) -> None:
    login_as(Role.MANAGER)
    assert client.post(PHOTO).status_code == 422


def test_unknown_room_is_404(client: TestClient, db: MagicMock) -> None:
    login_as(Role.MANAGER)
    db.get.return_value = None
    assert upload(client, JPEG).status_code == 404


@pytest.mark.parametrize("role", [Role.CLIENT, Role.TRACKING_AGENT, Role.PAYMENT_AGENT])
def test_only_the_manager_changes_photos(
    client: TestClient, db: MagicMock, room: Salle, role: Role
) -> None:
    login_as(role)
    assert upload(client, JPEG).status_code == 403
    assert client.delete(PHOTO).status_code == 403
    db.commit.assert_not_called()


def test_upload_requires_login(client: TestClient, room: Salle) -> None:
    assert upload(client, JPEG).status_code == 401
