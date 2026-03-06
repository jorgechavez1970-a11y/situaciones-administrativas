from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import get_settings
from app.db.base import *  # noqa: F401,F403
from app.db.session import SessionLocal, engine
from app.models.base import Base
from app.services.bootstrap import bootstrap_catalogs_and_roles
from app.services.db_migrations import migrate_situaciones_pk_to_id

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        migrate_situaciones_pk_to_id(db)
        bootstrap_catalogs_and_roles(db)
        db.commit()
        yield
    finally:
        db.close()


app = FastAPI(title=settings.APP_NAME, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


@app.get("/health")
def healthcheck():
    return {"status": "ok"}
