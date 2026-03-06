import os
from importlib import reload
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture(scope="session")
def client():
    root = Path(__file__).resolve().parents[1]
    test_db = root / "tests" / "test.db"
    if test_db.exists():
        test_db.unlink()

    os.environ["SECRET_KEY"] = "test_secret_key"
    os.environ["DATABASE_URL"] = f"sqlite:///{test_db.as_posix()}"
    os.environ["CORS_ORIGINS"] = "http://localhost"
    os.environ["DEFAULT_SUPERADMIN_USERNAME"] = "superadmin"
    os.environ["DEFAULT_SUPERADMIN_PASSWORD"] = "SuperAdmin123!"

    import app.core.config as config_module

    config_module.get_settings.cache_clear()

    import app.db.session as session_module

    reload(session_module)

    import app.main as main_module

    reload(main_module)

    with TestClient(main_module.app) as test_client:
        yield test_client

    if test_db.exists():
        try:
            test_db.unlink()
        except PermissionError:
            pass
