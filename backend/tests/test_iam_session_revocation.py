import uuid

import pytest
from fastapi import HTTPException

from app.modules.iam import security


class FakeRedis:
    def __init__(self, sessions):
        self.sessions = sessions

    async def scan_iter(self, match=None, count=None):
        for key in list(self.sessions):
            if key.startswith("session:"):
                yield key

    async def get(self, key):
        return self.sessions.get(key)

    async def delete(self, key):
        return int(self.sessions.pop(key, None) is not None)


@pytest.mark.asyncio
async def test_revoke_user_sessions_removes_only_target_user_sessions(monkeypatch):
    target_user = uuid.uuid4()
    other_user = uuid.uuid4()

    fake_redis = FakeRedis(
        {
            "session:target-1": str(target_user),
            "session:target-2": str(target_user),
            "session:other-1": str(other_user),
        }
    )

    monkeypatch.setattr(security, "get_redis", lambda: fake_redis)

    revoked = await security.revoke_user_sessions(target_user)

    assert revoked == 2
    assert "session:target-1" not in fake_redis.sessions
    assert "session:target-2" not in fake_redis.sessions
    assert fake_redis.sessions["session:other-1"] == str(other_user)


@pytest.mark.asyncio
async def test_revoke_user_sessions_returns_zero_when_no_sessions(monkeypatch):
    target_user = uuid.uuid4()
    fake_redis = FakeRedis({})

    monkeypatch.setattr(security, "get_redis", lambda: fake_redis)

    revoked = await security.revoke_user_sessions(target_user)

    assert revoked == 0


@pytest.mark.asyncio
async def test_revoke_user_sessions_fails_closed_when_redis_unavailable(monkeypatch):
    target_user = uuid.uuid4()

    class BrokenRedis:
        async def scan_iter(self, match=None, count=None):
            raise RuntimeError("Redis unavailable")
            yield

    monkeypatch.setattr(security, "get_redis", lambda: BrokenRedis())

    with pytest.raises(HTTPException) as exc:
        await security.revoke_user_sessions(target_user)

    assert exc.value.status_code == 503
