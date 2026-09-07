# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Russian-language ЕГЭ-style informatics course platform. `backend/` is a FastAPI + PostgreSQL API (asyncpg, raw SQL), `frontend/` is a Next.js 15 App Router client (React 19, Tailwind 4, Zustand). UI text, error messages and comments are in Russian — keep them that way.

## Commands

Backend (from `backend/`, Windows):
```powershell
.venv\Scripts\Activate.ps1
$env:PYTHONUTF8 = "1"          # required: sources and SQL are UTF-8
uvicorn app.main:app --reload   # http://localhost:8000
python scripts/bootstrap_auth.py  # applies migrations/*.sql in order + creates teacher account
python scripts/seed_task1.py
```

Frontend (from `frontend/`):
```bash
npm run dev     # http://localhost:3000, turbopack
npm run build
npm run lint
```

There is no test suite. `backend/Dockerfile` is stale (wrong `main.app` entrypoint, Python 3.9); local dev is the supported path.

Config lives in `backend/.env` (`DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_NAME`, `AUTH_SECRET`) and is committed intentionally. Frontend reads `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:8000`).

## Migrations

`backend/migrations/NNN_name.sql`, applied in filename order by `scripts/bootstrap_auth.py`, which splits files on `;` and runs each statement. Write idempotent DDL (`IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS`) — the script re-runs the whole directory every time. Never use `;` inside a statement body (e.g. PL/pgSQL blocks).

## Auth

fastapi-users with a **login** field standing in where the library expects `email` (`UserManager.create` looks users up via `get_by_email(user_create.login)`). JWT in an HttpOnly cookie `course_auth`; every frontend `fetch` must pass `credentials: 'include'`. Roles are a plain `users.role` text column; `current_teacher` in `app/auth/backend.py` is the teacher-only dependency, `current_active_user` the general one. `app/auth.py` is legacy and unused — the package `app/auth/` is live.

Note two DB access paths coexist: SQLAlchemy async (`app/auth/db.py`) for fastapi-users and migrations, and raw asyncpg per-request connections (`app/database.py:get_db`) for everything else, with a JSONB codec installed on each connection.

## Domain model

The content tree is a single self-referential table `task_tree(id, parent_id, title, position, is_hidden)`, three levels deep:

- depth 0 = **task** (ЕГЭ task number), keyed in API responses by `position`
- depth 1 = **variation**, keyed by `position`
- depth 2 = **problem**, ordered by `position`

Problems have no level column. Levels and control status are encoded as **marker rows** in the problem sequence: a node titled `lvl1`/`lvl2`/`lvl3` switches the current level, a node titled `control` switches subsequent problems to controls, until the next `lvl*` marker. `_compute_user_progress` in [users.py](backend/app/routes/users.py) walks this and is the canonical reader — mirror its logic rather than reinventing tree traversal.

Problem text/answers/reference solutions live as JSONB in `problem_variations.content` (`text`, `answer`, `solutions.analytical|spreadsheet`). Multiple `problem_variations` rows per problem are *attempts*: a student is on attempt N (`user_progress.progress`, 1-based) and may only submit for that attempt. Submission rules in [problems.py:162](backend/app/routes/problems.py#L162): `isCorrect` 1 = correct, 0 = wrong with attempts remaining, 2 = wrong on the last attempt (progress frozen, `last_attempts` incremented); a 60-second cooldown per attempt returns `status: "timeout"`.

`is_hidden` on tree nodes and variations hides content from students; teachers get it via `include_hidden`.

## Scoring

Duplicated deliberately on both sides and must stay in sync: [backend/app/scoring.py](backend/app/scoring.py) (leaderboard) and [frontend/src/lib/constants.ts](frontend/src/lib/constants.ts) + [progressCalculator.ts](frontend/src/lib/utils/progressCalculator.ts) (UI). Level weights lvl1/lvl2/lvl3 = 0.4/0.35/0.25; a level counts as fully done if *all* its controls are solved, otherwise it is the solved fraction of problems+controls. Primary score converts to a secondary (100-point) score via a piecewise-linear table capped at 29 primary points.

## Other backend areas

`theory.py` (slides), `tests.py` (test panels → tests → tasks, student answers and submissions), `lessons.py` (lessons linking tasks and tests), `board.py` (collaborative whiteboard over a WebSocket at `/ws/board/{lesson_id}`, authenticating by decoding the `course_auth` cookie JWT manually and holding in-memory `Room` state), `uploads.py` (serves files from `backend/uploads/**` with manual `..`/separator path guards — keep those guards on any new upload route).

## Frontend

`layout.tsx` → `AuthProvider` → `AppShell`; page components live under `src/app/**` and their pieces under `src/components/<page-name>/`. All server calls go through [src/lib/utils/api.ts](frontend/src/lib/utils/api.ts). Zustand stores: `useAuthStore` (session), `useProgressStore` (progress tree + derived scores, updated with immer), `useCodeStore`, `useViewStore`. `DataInitializer` is now a passthrough stub. Teacher-only UI is gated on `user.role === 'teacher'`; the backend enforces it independently.

## Style

Do not add comments. The existing code is essentially comment-free; add one only where the code is genuinely unclear.
