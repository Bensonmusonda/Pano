import asyncio
import logging
from pathlib import Path
from typing import Any, Protocol

import boto3
from botocore.config import Config as BotoConfig
from botocore.exceptions import BotoCoreError, ClientError

from app.config import get_settings
from app.errors import AppError

logger = logging.getLogger("pano.storage")


class StorageBackend(Protocol):
    async def put_bytes(self, key: str, data: bytes, content_type: str) -> str:
        """Persist bytes at `key` and return its public URL."""
        ...


class LocalStorageBackend:
    def __init__(self, root_dir: str, public_base_url: str) -> None:
        self.media_dir = Path(root_dir).resolve() / "media"
        self.media_dir.mkdir(parents=True, exist_ok=True)
        self.public_base_url = public_base_url.rstrip("/")

    async def put_bytes(self, key: str, data: bytes, content_type: str) -> str:
        clean_key = key.lstrip("/").replace("..", "")
        dest = (self.media_dir / clean_key).resolve()
        if not str(dest).startswith(str(self.media_dir)):
            raise ValueError("Invalid media storage path")
        dest.parent.mkdir(parents=True, exist_ok=True)
        await asyncio.to_thread(dest.write_bytes, data)
        return f"{self.public_base_url}/media/{clean_key}"


class S3StorageBackend:
    """S3-compatible object storage (Backblaze B2, Cloudflare R2, AWS S3, MinIO).
    When `public_base_url` is blank (private bucket), uploaded assets are served
    via `{api_public_base_url}/media/{object_key}` using authenticated S3 reads."""

    def __init__(
        self,
        endpoint_url: str,
        region_name: str,
        access_key_id: str,
        secret_access_key: str,
        bucket_name: str,
        public_base_url: str = "",
        api_public_base_url: str = "http://localhost:8000",
        key_prefix: str = "",
        client: object | None = None,
    ) -> None:
        self.bucket_name = bucket_name
        self.public_base_url = public_base_url.rstrip("/")
        self.api_public_base_url = api_public_base_url.rstrip("/")
        self.key_prefix = key_prefix.strip("/")
        normalized_endpoint = endpoint_url.strip()
        if normalized_endpoint and not normalized_endpoint.startswith(("http://", "https://")):
            normalized_endpoint = f"https://{normalized_endpoint}"
        self._client: Any = client or boto3.client(
            "s3",
            endpoint_url=normalized_endpoint,
            aws_access_key_id=access_key_id,
            aws_secret_access_key=secret_access_key,
            region_name=region_name or "auto",
            config=BotoConfig(
                signature_version="s3v4",
                request_checksum_calculation="when_required",
                response_checksum_validation="when_required",
            ),
        )

    def build_object_key(self, key: str) -> str:
        clean_key = key.lstrip("/").replace("..", "")
        if self.key_prefix and not clean_key.startswith(f"{self.key_prefix}/"):
            return f"{self.key_prefix}/{clean_key}"
        return clean_key

    async def put_bytes(self, key: str, data: bytes, content_type: str) -> str:
        object_key = self.build_object_key(key)

        def _upload() -> None:
            try:
                self._client.put_object(
                    Bucket=self.bucket_name,
                    Key=object_key,
                    Body=data,
                    ContentType=content_type,
                    CacheControl="public, max-age=31536000, immutable",
                )
            except (ClientError, BotoCoreError) as exc:
                logger.exception("S3 upload failed for key %s: %s", object_key, exc)
                raise AppError(
                    "Unable to save media right now. Please try again in a moment.",
                    status_code=502,
                    code="STORAGE_UNAVAILABLE",
                ) from exc

        await asyncio.to_thread(_upload)
        if self.public_base_url:
            return f"{self.public_base_url}/{object_key}"
        return f"{self.api_public_base_url}/media/{object_key}"

    async def head_object(self, key: str) -> dict[str, Any]:
        object_key = self.build_object_key(key)

        def _head() -> dict[str, Any]:
            try:
                return dict(self._client.head_object(Bucket=self.bucket_name, Key=object_key))
            except ClientError as exc:
                code = str(exc.response.get("Error", {}).get("Code", ""))
                status_code = exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode")
                if code in ("404", "NoSuchKey", "NotFound") or status_code == 404:
                    raise AppError("Object not found.", status_code=404, code="NOT_FOUND") from exc
                logger.exception("S3 head_object failed for key %s: %s", object_key, exc)
                raise AppError(
                    "Unable to access media storage right now. Please try again in a moment.",
                    status_code=502,
                    code="STORAGE_UNAVAILABLE",
                ) from exc
            except BotoCoreError as exc:
                logger.exception("S3 head_object transport failed for key %s: %s", object_key, exc)
                raise AppError(
                    "Unable to access media storage right now. Please try again in a moment.",
                    status_code=502,
                    code="STORAGE_UNAVAILABLE",
                ) from exc

        return await asyncio.to_thread(_head)

    async def get_object(
        self,
        key: str,
        range_header: str | None = None,
    ) -> dict[str, Any]:
        object_key = self.build_object_key(key)

        def _get() -> dict[str, Any]:
            kwargs: dict[str, Any] = {"Bucket": self.bucket_name, "Key": object_key}
            if range_header:
                kwargs["Range"] = range_header
            try:
                resp = self._client.get_object(**kwargs)
                body_bytes = resp["Body"].read()
                return {
                    "body": body_bytes,
                    "content_type": resp.get("ContentType") or "application/octet-stream",
                    "content_length": resp.get("ContentLength", len(body_bytes)),
                    "content_range": resp.get("ContentRange"),
                    "etag": resp.get("ETag"),
                }
            except ClientError as exc:
                code = str(exc.response.get("Error", {}).get("Code", ""))
                status_code = exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode")
                if code in ("404", "NoSuchKey", "NotFound") or status_code == 404:
                    raise AppError("Object not found.", status_code=404, code="NOT_FOUND") from exc
                if code == "InvalidRange" or status_code == 416:
                    raise AppError("Requested byte range invalid.", status_code=416, code="RANGE_NOT_SATISFIABLE") from exc
                logger.exception("S3 get_object failed for key %s: %s", object_key, exc)
                raise AppError(
                    "Unable to access media storage right now. Please try again in a moment.",
                    status_code=502,
                    code="STORAGE_UNAVAILABLE",
                ) from exc
            except BotoCoreError as exc:
                logger.exception("S3 get_object transport failed for key %s: %s", object_key, exc)
                raise AppError(
                    "Unable to access media storage right now. Please try again in a moment.",
                    status_code=502,
                    code="STORAGE_UNAVAILABLE",
                ) from exc

        return await asyncio.to_thread(_get)

    async def open_object_stream(
        self,
        key: str,
        range_header: str | None = None,
        chunk_size: int = 65536,
    ) -> dict[str, Any]:
        object_key = self.build_object_key(key)

        def _open() -> dict[str, Any]:
            kwargs: dict[str, Any] = {"Bucket": self.bucket_name, "Key": object_key}
            if range_header:
                kwargs["Range"] = range_header
            try:
                resp = self._client.get_object(**kwargs)
            except ClientError as exc:
                code = str(exc.response.get("Error", {}).get("Code", ""))
                status_code = exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode")
                if code in ("404", "NoSuchKey", "NotFound") or status_code == 404:
                    raise AppError("Object not found.", status_code=404, code="NOT_FOUND") from exc
                if code == "InvalidRange" or status_code == 416:
                    raise AppError(
                        "Requested byte range invalid.",
                        status_code=416,
                        code="RANGE_NOT_SATISFIABLE",
                    ) from exc
                logger.exception("S3 get_object stream failed for key %s: %s", object_key, exc)
                raise AppError(
                    "Unable to access media storage right now. Please try again in a moment.",
                    status_code=502,
                    code="STORAGE_UNAVAILABLE",
                ) from exc
            except BotoCoreError as exc:
                logger.exception("S3 get_object stream transport failed for key %s: %s", object_key, exc)
                raise AppError(
                    "Unable to access media storage right now. Please try again in a moment.",
                    status_code=502,
                    code="STORAGE_UNAVAILABLE",
                ) from exc

            body = resp["Body"]

            def _iter_chunks():
                try:
                    iter_fn = getattr(body, "iter_chunks", None)
                    if callable(iter_fn):
                        for chunk in iter_fn(chunk_size=chunk_size):
                            if chunk:
                                yield chunk
                    else:
                        data = body.read()
                        for offset in range(0, len(data), chunk_size):
                            yield data[offset : offset + chunk_size]
                finally:
                    close_fn = getattr(body, "close", None)
                    if callable(close_fn):
                        close_fn()

            return {
                "stream": _iter_chunks(),
                "content_type": resp.get("ContentType") or "application/octet-stream",
                "content_length": resp.get("ContentLength"),
                "content_range": resp.get("ContentRange"),
                "etag": resp.get("ETag"),
            }

        return await asyncio.to_thread(_open)


R2StorageBackend = S3StorageBackend

_storage_instance: StorageBackend | None = None


def get_storage_backend() -> StorageBackend:
    global _storage_instance
    if _storage_instance is not None:
        return _storage_instance

    settings = get_settings()
    backend_kind = settings.storage_backend.lower()

    if backend_kind in ("s3", "r2"):
        endpoint = settings.s3_endpoint_url or (
            f"https://{settings.r2_account_id}.r2.cloudflarestorage.com"
            if settings.r2_account_id
            else ""
        )
        access_key = settings.s3_access_key_id or settings.r2_access_key_id
        secret_key = settings.s3_secret_access_key or settings.r2_secret_access_key
        bucket = settings.s3_bucket_name or settings.r2_bucket_name
        public_url = settings.s3_public_base_url or settings.r2_public_base_url
        _storage_instance = S3StorageBackend(
            endpoint_url=endpoint,
            region_name=settings.s3_region or "auto",
            access_key_id=access_key,
            secret_access_key=secret_key,
            bucket_name=bucket,
            public_base_url=public_url,
            api_public_base_url=settings.public_base_url,
            key_prefix=settings.s3_key_prefix,
        )
    else:
        _storage_instance = LocalStorageBackend(
            root_dir=settings.local_storage_root,
            public_base_url=settings.public_base_url,
        )
    return _storage_instance
