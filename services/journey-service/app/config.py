from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    transport_service_url: str = "http://localhost:8001/api/transport"
    http_timeout_s: float = 20.0
    network_refresh_s: int = 3600  # how long the transit network is kept in memory


settings = Settings()
