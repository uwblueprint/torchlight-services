from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Torchlight Services API"
    app_version: str = "0.1.0"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"
    database_url: str = "postgresql+asyncpg://torchlight:torchlight@localhost:5432/torchlight"

    # AUTH-01: staff access tokens. An empty issuer disables every protected route (fail closed).
    auth_issuer: str = ""
    auth_audience: str = "authenticated"
    auth_jwks_url: str = ""
    auth_jwks_cache_seconds: int = 600
    auth_clock_skew_seconds: int = 60
    # Approved staff email allowlist. A domain permits an invitation; it never grants a role.
    staff_email_domains: str = ""

    @property
    def jwks_url(self) -> str:
        if self.auth_jwks_url:
            return self.auth_jwks_url
        if not self.auth_issuer:
            return ""
        return f"{self.auth_issuer.rstrip('/')}/.well-known/jwks.json"

    @property
    def approved_staff_domains(self) -> tuple[str, ...]:
        return tuple(
            domain.strip().lower()
            for domain in self.staff_email_domains.split(",")
            if domain.strip()
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
