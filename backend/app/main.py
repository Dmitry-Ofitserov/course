from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .routes import users, tasks, problems, uploads, problems

app = FastAPI(title="Course Platform API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "https://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(users.router)
app.include_router(tasks.router)
app.include_router(problems.router)
app.include_router(uploads.router)
app.include_router(problems.router)

@app.get("/")
async def root():
    return {"message": "Course Platform API"}