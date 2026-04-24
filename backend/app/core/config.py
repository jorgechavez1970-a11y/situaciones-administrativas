from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


INSECURE_SECRET_KEY_MARKERS = {
    "change_this_super_secret_key",
    "change_this_prod_secret_key",
    "change_this_dev_secret_key",
}
DEFAULT_SUPERADMIN_PASSWORD_MARKERS = {
    "SuperAdmin123!",
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    APP_NAME: str = "Situaciones Administrativas API"
    ENV: str = "dev"
    SECRET_KEY: str
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120
    DATABASE_URL: str
    CORS_ORIGINS: str = "http://localhost:5500"
    TRUSTED_HOSTS: str = "localhost,127.0.0.1"
    CORS_ORIGIN_REGEX: str = (
        r"^https?://(localhost|127\.0\.0\.1|0\.0\.0\.0"
        r"|10\.\d{1,3}\.\d{1,3}\.\d{1,3}"
        r"|192\.168\.\d{1,3}\.\d{1,3}"
        r"|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$"
    )
    DEFAULT_SUPERADMIN_USERNAME: str | None = None
    DEFAULT_SUPERADMIN_PASSWORD: str | None = None
    DEV_SUPERADMIN_USERNAME: str = "superadmin"
    DEV_SUPERADMIN_PASSWORD: str = "SuperAdmin123!"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def trusted_hosts_list(self) -> list[str]:
        return [host.strip() for host in self.TRUSTED_HOSTS.split(",") if host.strip()]

    @property
    def is_production(self) -> bool:
        return self.ENV.strip().lower() == "prod"

    @property
    def bootstrap_superadmin_credentials(self) -> tuple[str, str] | None:
        env = self.ENV.strip().lower()
        if self.DEFAULT_SUPERADMIN_USERNAME and self.DEFAULT_SUPERADMIN_PASSWORD:
            return (self.DEFAULT_SUPERADMIN_USERNAME, self.DEFAULT_SUPERADMIN_PASSWORD)
        if env == "dev":
            return (self.DEV_SUPERADMIN_USERNAME, self.DEV_SUPERADMIN_PASSWORD)
        return None

    def validate_runtime_settings(self) -> None:
        has_bootstrap_username = bool((self.DEFAULT_SUPERADMIN_USERNAME or "").strip())
        has_bootstrap_password = bool((self.DEFAULT_SUPERADMIN_PASSWORD or "").strip())

        if has_bootstrap_username != has_bootstrap_password:
            raise ValueError(
                "DEFAULT_SUPERADMIN_USERNAME y DEFAULT_SUPERADMIN_PASSWORD deben configurarse juntos o dejarse vacíos"
            )

        if not self.is_production:
            return

        secret_key = (self.SECRET_KEY or "").strip()
        if len(secret_key) < 32 or secret_key in INSECURE_SECRET_KEY_MARKERS or "change_this" in secret_key.lower():
            raise ValueError(
                "SECRET_KEY insegura para producción. Configure una clave larga, aleatoria y distinta a los valores de ejemplo"
            )

        trusted_hosts = self.trusted_hosts_list
        if not trusted_hosts or trusted_hosts == ["*"]:
            raise ValueError("TRUSTED_HOSTS debe definirse explícitamente en producción")

        if has_bootstrap_password and self.DEFAULT_SUPERADMIN_PASSWORD in DEFAULT_SUPERADMIN_PASSWORD_MARKERS:
            raise ValueError(
                "DEFAULT_SUPERADMIN_PASSWORD usa una credencial conocida. Defina una temporal fuerte o deje el bootstrap vacío"
            )


@lru_cache
def get_settings() -> Settings:
    return Settings()
