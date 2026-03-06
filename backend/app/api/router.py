from fastapi import APIRouter

from app.api.routes import audit, auth, catalog, permissions, situations, users

api_router = APIRouter(prefix="/api")
api_router.include_router(auth.router)
api_router.include_router(catalog.router)
api_router.include_router(users.router)
api_router.include_router(permissions.router)
api_router.include_router(situations.router)
api_router.include_router(audit.router)
