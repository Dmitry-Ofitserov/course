import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .routes import users, tasks, problems, uploads, theory, tests, lessons, goals, board, tooltips, task_groups, staging as staging_routes, impersonation, presence, backups as backup_routes, exam_dates, kompege, answer_counts
from . import staging, backups
from .auth.backend import auth_backend, fastapi_users
from .schemas import UserRead, UserUpdate

app = FastAPI(title="Course Platform API")

CORS_ORIGINS = os.getenv(
    "CORS_ORIGINS", "http://localhost:3000,https://localhost:3000"
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Content-Version", "X-Pending-Changes"],
)


@app.middleware("http")
async def cross_origin_resource_policy(request, call_next):
    response = await call_next(request)
    response.headers.setdefault("Cross-Origin-Resource-Policy", "cross-origin")
    response.headers["X-Content-Version"] = str(staging.CURRENT_VERSION)
    response.headers["X-Pending-Changes"] = str(staging.PENDING_COUNT)
    return response


@app.on_event("startup")
async def load_content_version():
    import asyncio
    from .database import get_db
    async for conn in get_db():
        await staging.current_version(conn)
        await staging.refresh_pending_count(conn)
        break
    asyncio.create_task(staging_routes.scheduler_loop())
    asyncio.create_task(backups.backup_loop())

app.include_router(
    fastapi_users.get_auth_router(auth_backend),
    prefix="/auth",
    tags=["auth"],
)
app.include_router(users.router)
app.include_router(
    fastapi_users.get_users_router(UserRead, UserUpdate),
    prefix="/users",
    tags=["users"],
)

app.include_router(tasks.router)
app.include_router(problems.router)
app.include_router(uploads.router)
app.include_router(theory.router)
app.include_router(kompege.router)
app.include_router(tests.router)
app.include_router(lessons.router)
app.include_router(goals.router)
app.include_router(board.router)
app.include_router(tooltips.router)
app.include_router(task_groups.router)
app.include_router(staging_routes.router)
app.include_router(backup_routes.router)
app.include_router(exam_dates.router)
app.include_router(answer_counts.router)
app.include_router(impersonation.router)
app.include_router(presence.router)

@app.get("/")
async def root():
    return {"message": "Course Platform API"}
