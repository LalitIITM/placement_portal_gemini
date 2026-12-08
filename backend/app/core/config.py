from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "Placement, Training & Career Platform"
    ENVIRONMENT: str = "development"
    DATABASE_URL: str = "postgresql+asyncpg://placement_user:placement_password@localhost:5432/placement_db"
    REDIS_URL: str = "redis://localhost:6379/0"
    SECRET_KEY: str = "change-me-in-production-super-secret-key"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    GOOGLE_CLIENT_ID: str = ""
    ALLOWED_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "https://*.vercel.app",
    ]

    @model_validator(mode="after")
    def validate_production_secret(self):
        environment = self.ENVIRONMENT.strip().lower()

        if environment in {"production", "prod"}:
            secret = self.SECRET_KEY.strip()
            if (
                len(secret) < 32
                or secret.lower().startswith("change-me")
                or secret.lower() in {"secret", "password"}
            ):
                raise ValueError(
                    "Production requires a strong SECRET_KEY of at least 32 characters. "
                    "Generate one using: openssl rand -hex 32"
                )

        return self

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
