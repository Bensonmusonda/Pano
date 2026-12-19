import asyncio
from pathlib import Path
from typing import Protocol

import boto3
from botocore.config import Config as BotoConfig

from app.config import get_settings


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


class R2StorageBackend:
    def __init__(
        self,
        account_id: str,
        access_key_id: str,
        secret_access_key: str,
        bucket_name: str,
        public_base_url: str,
    ) -> None:
        self.bucket_name = bucket_name
        self.public_base_url = public_base_url.rstrip("/")
        endpoint_url = f"https://{account_id}.r2.cloudflarestorage.com"
        self._client = boto3.client(
            "s3",
            endpoint_url=endpoint_url,
            aws_access_key_id=access_key_id,
            aws_secret_access_key=secret_access_key,
            region_name="auto",
            config=BotoConfig(signature_version="s3v4"),
        )

    async def put_bytes(self, key: str, data: bytes, content_type: str) -> str:
        clean_key = key.lstrip("/")

        def _upload() -> None:
            self._client.put_object(
                Bucket=self.bucket_name,
                Key=clean_key,
                Body=data,
                ContentType=content_type,
                CacheControl="public, max-age=31536000, immutable",
            )

        await asyncio.to_thread(_upload)
        return f"{self.public_base_url}/{clean_key}"


_storage_instance: StorageBackend | None = None


def get_storage_backend() -> StorageBackend:
    global _storage_instance
    if _storage_instance is not None:
        return _storage_instance

    settings = get_settings()
    if settings.storage_backend.lower() == "r2":
        _storage_instance = R2StorageBackend(
            account_id=settings.r2_account_id,
            access_key_id=settings.r2_access_key_id,
            secret_access_key=settings.r2_secret_access_key,
            bucket_name=settings.r2_bucket_name,
            public_base_url=settings.r2_public_base_url,
        )
    else:
        _storage_instance = LocalStorageBackend(
            root_dir=settings.local_storage_root,
            public_base_url=settings.public_base_url,
        )
    return _storage_instance
