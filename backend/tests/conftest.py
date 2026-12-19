from collections.abc import AsyncGenerator

import httpx
import pytest_asyncio
from sqlalchemy import text

from app.db import async_session_factory, engine
from app.main import app


@pytest_asyncio.fixture(scope="session", autouse=True)
async def dispose_engine_at_end() -> AsyncGenerator[None, None]:
    yield
    await engine.dispose()


@pytest_asyncio.fixture
async def client() -> AsyncGenerator[httpx.AsyncClient, None]:
    async with async_session_factory() as db:
        await db.execute(text("DELETE FROM rate_limit_buckets"))
        await db.commit()

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport,
        base_url="http://testserver",
    ) as ac:
        yield ac
