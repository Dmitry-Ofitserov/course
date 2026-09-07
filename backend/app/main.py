import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .routes import users, tasks, problems, uploads, theory, tests, lessons, board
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
)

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
app.include_router(tests.router)
app.include_router(lessons.router)
app.include_router(board.router)

@app.get("/")
async def root():
    return {"message": "Course Platform API"}
