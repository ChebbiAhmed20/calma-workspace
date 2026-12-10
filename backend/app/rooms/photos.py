"""Room photos: uploaded image files kept on disk, under settings.upload_dir/salles.

Only the backend names the files (a random name), so an upload can never choose its path.
"""

import secrets
from pathlib import Path

from app.config import get_settings
from app.errors import InvalidInputError

MAX_BYTES = 5 * 1024 * 1024
URL_PREFIX = "/api/v1/uploads/salles/"

# The file's first bytes say what it really is; its name and Content-Type can lie.
_SIGNATURES = {b"\xff\xd8\xff": "jpg", b"\x89PNG\r\n\x1a\n": "png"}


class PhotoTooLargeError(InvalidInputError):
    def __init__(self) -> None:
        super().__init__("La photo dépasse 5 Mo.")


class PhotoTypeError(InvalidInputError):
    def __init__(self) -> None:
        super().__init__("La photo doit être une image JPEG, PNG ou WebP.")


def image_extension(data: bytes) -> str:
    """The extension ("jpg", "png" or "webp") from the file's content; anything else is refused."""
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    for signature, ext in _SIGNATURES.items():
        if data.startswith(signature):
            return ext
    raise PhotoTypeError()


def folder() -> Path:
    path = get_settings().upload_dir / "salles"
    path.mkdir(parents=True, exist_ok=True)
    return path


def save(data: bytes) -> str:
    """Writes the image under a random name and returns its public address."""
    if len(data) > MAX_BYTES:
        raise PhotoTooLargeError()
    name = f"{secrets.token_hex(16)}.{image_extension(data)}"
    (folder() / name).write_bytes(data)
    return URL_PREFIX + name


def delete(url: str | None) -> None:
    """Removes a photo saved by save(). Other addresses (old links) are left alone."""
    if not url or not url.startswith(URL_PREFIX):
        return
    name = Path(url.removeprefix(URL_PREFIX)).name  # never a path outside the folder
    (folder() / name).unlink(missing_ok=True)
