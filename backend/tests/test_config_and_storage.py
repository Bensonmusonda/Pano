from pathlib import Path

import pytest

from app.config import normalize_asyncpg_url
from app.services.storage import S3StorageBackend


class _FakeS3Body:
    def __init__(self, data: bytes) -> None:
        self._data = data

    def read(self) -> bytes:
        return self._data


class _FakeS3Client:
    def __init__(self) -> None:
        self.calls: list[dict[str, object]] = []
        self.objects: dict[str, bytes] = {}

    def put_object(self, **kwargs: object) -> None:
        self.calls.append(kwargs)
        self.objects[str(kwargs["Key"])] = bytes(kwargs["Body"])  # type: ignore[arg-type]

    def get_object(self, **kwargs: object) -> dict[str, object]:
        data = self.objects[str(kwargs["Key"])]
        return {
            "Body": _FakeS3Body(data),
            "ContentType": "image/webp",
            "ContentLength": len(data),
            "ETag": '"fake-etag"',
        }


def test_normalize_asyncpg_url_for_aiven_and_managed_postgres() -> None:
    aiven_url = "postgres://avnadmin:secret@pg-pano.aivencloud.com:21840/defaultdb?sslmode=require"
    assert normalize_asyncpg_url(aiven_url) == (
        "postgresql+asyncpg://avnadmin:secret@pg-pano.aivencloud.com:21840/defaultdb?ssl=require"
    )

    pg_url = "postgresql://user:pass@host:5432/pano?sslmode=verify-full&application_name=pano"
    assert normalize_asyncpg_url(pg_url) == (
        "postgresql+asyncpg://user:pass@host:5432/pano?ssl=require&application_name=pano"
    )

    local_url = "postgresql+asyncpg://pano:pass@127.0.0.1:5433/pano"
    assert normalize_asyncpg_url(local_url) == local_url


@pytest.mark.asyncio
async def test_s3_storage_backend_prefixes_shared_backblaze_bucket() -> None:
    fake_client = _FakeS3Client()
    backend = S3StorageBackend(
        endpoint_url="https://s3.us-west-004.backblazeb2.com",
        region_name="us-west-004",
        access_key_id="key",
        secret_access_key="secret",
        bucket_name="my-portfolio-bucket",
        public_base_url="https://f004.backblazeb2.com/file/my-portfolio-bucket/",
        key_prefix="/pano/",
        client=fake_client,
    )

    url = await backend.put_bytes("flyers/abc_cover.webp", b"webp-data", "image/webp")
    assert url == "https://f004.backblazeb2.com/file/my-portfolio-bucket/pano/flyers/abc_cover.webp"
    assert len(fake_client.calls) == 1
    assert fake_client.calls[0]["Bucket"] == "my-portfolio-bucket"
    assert fake_client.calls[0]["Key"] == "pano/flyers/abc_cover.webp"
    assert fake_client.calls[0]["ContentType"] == "image/webp"


@pytest.mark.asyncio
async def test_s3_private_bucket_proxy_urls_when_public_base_url_blank() -> None:
    fake_client = _FakeS3Client()
    backend = S3StorageBackend(
        endpoint_url="https://s3.us-west-004.backblazeb2.com",
        region_name="us-west-004",
        access_key_id="key",
        secret_access_key="secret",
        bucket_name="pano-objects",
        public_base_url="",
        api_public_base_url="https://pano-api.onrender.com",
        key_prefix="",
        client=fake_client,
    )

    url = await backend.put_bytes("flyers/test_cover.webp", b"webp-bytes", "image/webp")
    assert url == "https://pano-api.onrender.com/media/flyers/test_cover.webp"
    fetched = await backend.get_object("flyers/test_cover.webp")
    assert fetched["body"] == b"webp-bytes"


@pytest.mark.asyncio
async def test_send_otp_email_via_brevo_http_api(monkeypatch: pytest.MonkeyPatch) -> None:
    from types import SimpleNamespace
    import app.services.email as email_mod

    captured: dict[str, object] = {}

    class _FakeResp:
        status_code = 201
        text = "{}"

    class _FakeAsyncClient:
        def __init__(self, *args: object, **kwargs: object) -> None:
            pass

        async def __aenter__(self) -> "_FakeAsyncClient":
            return self

        async def __aexit__(self, *args: object) -> None:
            return None

        async def post(self, url: str, headers: dict[str, str], json: dict[str, object]) -> _FakeResp:
            captured["url"] = url
            captured["headers"] = headers
            captured["json"] = json
            return _FakeResp()

    monkeypatch.setattr(
        email_mod,
        "get_settings",
        lambda: SimpleNamespace(
            brevo_api_key="xkeysib-test-key",
            resend_api_key="",
            smtp_host="",
            email_from="Pano <bennieslab@gmail.com>",
            env="production",
        ),
    )
    monkeypatch.setattr(email_mod.httpx, "AsyncClient", _FakeAsyncClient)

    await email_mod.send_otp_email("guest@lusaka.zm", "654321")
    assert captured["url"] == "https://api.brevo.com/v3/smtp/email"
    assert captured["headers"] == {"api-key": "xkeysib-test-key", "accept": "application/json"}
    body = captured["json"]
    assert isinstance(body, dict)
    assert body["sender"] == {"name": "Pano", "email": "bennieslab@gmail.com"}
    assert body["to"] == [{"email": "guest@lusaka.zm"}]


@pytest.mark.asyncio
async def test_email_delivery_errors_do_not_leak_internal_details(monkeypatch: pytest.MonkeyPatch) -> None:
    from types import SimpleNamespace
    import app.services.email as email_mod
    from app.errors import AppError

    def _boom_smtp(*_args: object, **_kwargs: object) -> None:
        raise TimeoutError("timed out connecting to smtp-relay.brevo.com:587")

    monkeypatch.setattr(
        email_mod,
        "get_settings",
        lambda: SimpleNamespace(
            brevo_api_key="",
            resend_api_key="",
            smtp_host="smtp-relay.brevo.com",
            smtp_port=587,
            smtp_user="u",
            smtp_password="p",
            smtp_use_tls=True,
            email_from="Pano <bennieslab@gmail.com>",
            env="production",
        ),
    )
    monkeypatch.setattr(email_mod, "_send_via_smtp", _boom_smtp)

    with pytest.raises(AppError) as exc_info:
        await email_mod.send_otp_email("guest@lusaka.zm", "654321")

    msg = exc_info.value.message
    assert exc_info.value.status_code == 502
    assert exc_info.value.code == "EMAIL_DELIVERY_FAILED"
    for forbidden in ("SMTP", "Render", "587", "BREVO_API_KEY", "smtp-relay"):
        assert forbidden.lower() not in msg.lower()


@pytest.mark.asyncio
async def test_s3_errors_do_not_leak_provider_details() -> None:
    from botocore.exceptions import ClientError
    from app.errors import AppError

    class _FailingS3Client:
        def put_object(self, **_kwargs: object) -> None:
            raise ClientError(
                {"Error": {"Code": "AccessDenied", "Message": "Secret bucket denied"}, "ResponseMetadata": {"HTTPStatusCode": 403}},
                "PutObject",
            )

        def get_object(self, **_kwargs: object) -> dict[str, object]:
            raise ClientError(
                {"Error": {"Code": "InternalError", "Message": "Backblaze internal failure"}, "ResponseMetadata": {"HTTPStatusCode": 500}},
                "GetObject",
            )

    backend = S3StorageBackend(
        endpoint_url="https://s3.us-east-005.backblazeb2.com",
        region_name="us-east-005",
        access_key_id="key",
        secret_access_key="secret",
        bucket_name="pano-objects",
        public_base_url="",
        api_public_base_url="https://pano-8iev.onrender.com",
        key_prefix="",
        client=_FailingS3Client(),
    )

    for call in (backend.put_bytes("flyers/a.webp", b"x", "image/webp"), backend.get_object("tiles/lusaka.pmtiles")):
        with pytest.raises(AppError) as exc_info:
            await call
        msg = exc_info.value.message
        assert exc_info.value.status_code == 502
        assert exc_info.value.code == "STORAGE_UNAVAILABLE"
        for forbidden in ("Backblaze", "pano-objects", "AccessDenied", "InternalError", "s3"):
            assert forbidden.lower() not in msg.lower()


def test_alembic_bundled_schema_matches_docs_schema() -> None:
    repo_root = Path(__file__).resolve().parents[2]
    docs_schema = (repo_root / "docs" / "schema.sql").read_text(encoding="utf-8")
    alembic_schema = (repo_root / "backend" / "alembic" / "schema.sql").read_text(encoding="utf-8")
    assert docs_schema == alembic_schema
