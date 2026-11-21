import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from .routes import users, tasks, problems, uploads, theory, tests, lessons, goals, board, tooltips, topics, guest, stats, task_groups, staging as staging_routes, impersonation, presence, backups as backup_routes, exam_dates, kompege, answer_counts, score_conversion, deploy_status, answer_cooldown, parent, board_elements, interactive_lessons
from . import staging, backups, scoring, guests
from .security import ALLOWED_ORIGINS, COOKIE_SECURE, DOCS_ENABLED, IP_THROTTLE, TOO_MANY_ATTEMPTS, origin_allowed
from .routes.impersonation import IMPERSONATOR_COOKIE
from .database import close_pool, connection
from .auth.backend import auth_backend, fastapi_users


@asynccontextmanager
async def lifespan(_app: FastAPI):
    async with connection() as conn:
        await staging.current_version(conn)
        await staging.refresh_pending_count(conn)
        await scoring.load_conversion(conn)
    loops = [
        asyncio.create_task(staging_routes.scheduler_loop()),
        asyncio.create_task(backups.backup_loop()),
        asyncio.create_task(guests.sweep_loop()),
    ]
    yield
    for task in loops:
        task.cancel()
    await close_pool()


app = FastAPI(
    title="Course Platform API",
    lifespan=lifespan,
    docs_url="/docs" if DOCS_ENABLED else None,
    redoc_url=None,
    openapi_url="/openapi.json" if DOCS_ENABLED else None,
)

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}

app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(ALLOWED_ORIGINS),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Content-Version", "X-Pending-Changes", "X-Draft-Staged"],
)


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.method not in SAFE_METHODS and not origin_allowed(request.headers.get("origin")):
        return JSONResponse({"detail": "Запрос с чужого сайта отклонён"}, status_code=403)
    login = request.method == "POST" and request.url.path == "/auth/login"
    client_ip = request.client.host if request.client else "unknown"
    if login and IP_THROTTLE.blocked(client_ip):
        return JSONResponse({"detail": TOO_MANY_ATTEMPTS}, status_code=429)

    staged = staging.track_request()
    response = await call_next(request)

    if login and response.status_code == 400:
        IP_THROTTLE.fail(client_ip)
    if request.method == "POST" and request.url.path == "/auth/logout":
        response.delete_cookie(IMPERSONATOR_COOKIE, path="/", secure=COOKIE_SECURE, httponly=True, samesite="lax")
    response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
    response.headers["X-Content-Type-Options"] = "nosniff"
    if request.url.path.startswith("/uploads/"):
        response.headers["Cache-Control"] = "private, no-cache"
        if response.headers.get("content-type", "").split(";")[0] != "application/pdf":
            response.headers["Content-Security-Policy"] = "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'"
    response.headers["X-Content-Version"] = str(staging.CURRENT_VERSION)
    response.headers["X-Pending-Changes"] = str(staging.PENDING_COUNT)
    if staged:
        response.headers["X-Draft-Staged"] = "1"
    return response


app.include_router(
    fastapi_users.get_auth_router(auth_backend),
    prefix="/auth",
    tags=["auth"],
)
app.include_router(users.router)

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
app.include_router(topics.router)
app.include_router(guest.router)
app.include_router(stats.router)
app.include_router(task_groups.router)
app.include_router(staging_routes.router)
app.include_router(backup_routes.router)
app.include_router(exam_dates.router)
app.include_router(answer_counts.router)
app.include_router(score_conversion.router)
app.include_router(impersonation.router)
app.include_router(presence.router)
app.include_router(deploy_status.router)
app.include_router(answer_cooldown.router)
app.include_router(board_elements.router)
app.include_router(interactive_lessons.router)
app.include_router(parent.links)
app.include_router(parent.router)

@app.get("/")
async def root():
    return {"message": "Course Platform API"}
