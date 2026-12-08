import hashlib

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.modules.iam.seed import hash_password, verify_password


def test_new_password_uses_argon2id():
    hashed = hash_password("StrongPass_123!")

    assert hashed.startswith("$argon2id$")
    assert hashed != hash_password("StrongPass_123!")


def test_argon2_password_verification():
    hashed = hash_password("StrongPass_123!")

    assert verify_password("StrongPass_123!", hashed) == (True, False)
    assert verify_password("WrongPass_123!", hashed) == (False, False)


def test_legacy_sha256_password_verification():
    raw_password = "123456"
    legacy_hash = hashlib.sha256(f"iitm_career_os::{raw_password}".encode("utf-8")).hexdigest()

    assert verify_password(raw_password, legacy_hash) == (True, True)
    assert verify_password("wrong-password", legacy_hash) == (False, False)


def test_empty_or_invalid_hash_is_rejected():
    assert verify_password("password", "") == (False, False)
    assert verify_password("password", "invalid-hash") == (False, False)


def test_production_rejects_placeholder_secret():
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            ENVIRONMENT="production",
            SECRET_KEY="change-me-in-production-super-secret-key",
        )


def test_production_accepts_strong_secret():
    settings = Settings(
        _env_file=None,
        ENVIRONMENT="production",
        SECRET_KEY="a" * 64,
    )
    assert settings.ENVIRONMENT == "production"


def test_development_allows_placeholder_secret():
    settings = Settings(
        _env_file=None,
        ENVIRONMENT="development",
        SECRET_KEY="change-me-in-production-super-secret-key",
    )
    assert settings.ENVIRONMENT == "development"
