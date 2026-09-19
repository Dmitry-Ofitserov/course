# SSR migration plan

Goal: kill the blank-content flash. Today every page mounts empty, then a
`useEffect` fires the first request. Data must instead arrive with the HTML /
RSC payload. Explicitly **no prefetching** — the user rejected it.

Constraints that must survive the migration:
- Docker only. `docker compose up -d --build frontend` after every frontend edit.
- ESLint is skipped at build, **type errors still fail the build**.
- UI text stays Russian. No comments in new code.
- Page files under `src/app/**` export only a default + Next's named exports.

---

## Phase 0 — plumbing (do this first, nothing works without it)

### 0.1 Second API URL
`NEXT_PUBLIC_API_BASE_URL` is baked into the bundle at build time and points at
`http://localhost:8000`, which is the **host's** view. From inside the frontend
container that is ECONNREFUSED (verified). Container→container is
`http://backend:8000` over the compose default network.

- `docker-compose.yml`, frontend service: add a runtime `environment:` block
  with `INTERNAL_API_URL: http://backend:8000`. It must NOT be a build arg and
  must NOT be `NEXT_PUBLIC_*` — it stays server-private and needs no rebuild to
  change.

### 0.2 `src/lib/utils/serverApi.ts`
New file, server-only. Must not be imported from any `'use client'` module.

```ts
import { cookies } from 'next/headers';

const BASE = process.env.INTERNAL_API_URL || 'http://backend:8000';

export async function serverFetch(path: string, init?: RequestInit) { ... }
```

Responsibilities:
- prefix `BASE`
- `await cookies()` (async in Next 15), read `course_auth`, and set a
  `Cookie: course_auth=<value>` header by hand. Node's `fetch` has no cookie
  jar; `credentials: 'include'` is a browser instruction and a **no-op** here.
  Without this every server fetch gets 401 (verified).
- `cache: 'no-store'` — this is per-user data.
- return parsed JSON, throw on non-ok.

Then add typed server twins for the endpoints each migrated page needs, e.g.
`serverFetchMe()`, `serverFetchUserProgress(id)`, `serverFetchTheorySlides()`.
Do **not** try to convert all 87 `credentials: 'include'` call sites in
`api.ts`. The client versions stay exactly as they are — they are still used for
mutations, reloads and teacher actions. Only the *initial page load* path gets a
server twin.

### 0.3 `loading.tsx`
None exist anywhere today. Every route that becomes dynamic needs one, or TTFB
regresses into a white screen. Add `loading.tsx` at:
`app/`, `app/theory/`, `app/exams/`, `app/tasks/[id]/`, and the solve page
segment. Each renders the page's static chrome (header, panel frames) with
skeleton blocks — never the word «Загрузка...» alone, that reintroduces the
flash in a new costume.

### 0.4 Verify the plumbing before touching pages
Make one throwaway server component that calls `serverFetch('/users/me')` and
renders the login. Rebuild, hit it, confirm 200 and the right user. If this
doesn't work, nothing downstream will.

---

## Phase 1 — the auth head of the waterfall

`AuthProvider` calls `loadMe()` in a `useEffect`. Everything else is gated on
`user.id` / `role`, so all five `DataBootstrap` loads chain behind it. This is
the single biggest win.

- `app/layout.tsx` becomes async: `const user = await serverFetchMe()`.
- Pass `user` into `AuthProvider` as an `initialUser` prop.
- `AuthProvider` seeds `useAuthStore` with it **during render**, not in an
  effect:
  ```ts
  if (initialUser && useAuthStore.getState().status === 'loading') {
      useAuthStore.setState({ user: initialUser, status: 'authenticated' });
  }
  ```
  An effect would still paint one empty frame, which is the whole bug.
- Keep `loadMe()` as a fallback for the case where `initialUser` is null.
- **Login and logout stay client-side.** The browser must receive the
  `Set-Cookie` itself; a server-side login would put the cookie on the Node
  process. After login, `router.refresh()` so the server re-renders with the
  new cookie.
- `middleware.ts` already redirects on a missing `course_auth`, so the layout
  can assume a cookie exists on non-`/login` routes.

Once this lands, `DataBootstrap`'s five loads all start at once instead of
after a round trip. Measure here before continuing — this alone may remove most
of the perceived lag.

---

## Phase 2 — page by page, easiest first

Pattern for every page:

1. `page.tsx` becomes an async server component. It fetches and renders a
   client component, passing data as props.
2. The client component moves to `src/components/<page-name>/<Name>Client.tsx`
   with `'use client'` and keeps all the existing interactivity verbatim.
3. Where the data lives in a Zustand store, hydrate from props during render.
4. Anything that changes **without navigation** keeps its client fetch:
   teacher switching student, `reloadKey`, submissions, teacher content edits.
   After a mutation, `router.refresh()` re-runs the server fetch.

### 2.1 `/theory` — simplest, do it first
Pure `useState` + `fetchTheorySlides()`, discarded on unmount, re-flashes
«Загрузка...» every visit. Server-fetch the slides, pass as
`initialSlides`. `reload()` stays client-side for the teacher's add / move /
delete / hide, or swap it for `router.refresh()`.
The Подсказки tab reads `useTooltipStore` (already bulk-loaded) — leave alone.

### 2.2 `/exams`
Same shape: `Promise.all([fetchTestBoard(studentId), fetchMockResults(studentId)])`
in local state. Note it depends on the **viewed** student, so the server
component needs the effective user id — read it from `/users/me` plus the
teacher's selection. If the selection lives only in client state, server-render
for the default (self) case and let the client refetch on a switch; that switch
is not a navigation, so a brief load there is acceptable.

### 2.3 `/tasks/[id]`
Renders `VariationGrid` only once `completionData` exists, else "Loading task
data...". Server-fetch progress for the effective user and hydrate
`useProgressStore` during render. `updateLastLocation` stays a client effect —
it's a write, not a read.

### 2.4 Solve page — hardest, do it last
`.../tasks/[id]/variations/[VariationOrder]/levels/[level]/page.tsx`

Three chained round trips: `/users/me` → `/users/{id}/progress` →
`/api/problems/batch`. The third is chained because `problemIds` are *derived*
from `completionData`.

**Backend change required.** Let `/api/problems/batch` accept coordinates
(`task position`, `variation position`, `level`, `user_id`) as an alternative to
`problem_ids`. Server side it resolves them via `_tree_index` /
`_compute_user_progress` — the same walk the frontend is doing by hand. Keep the
`problem_ids` form working; the client still uses it for `reloadProblems()`.
Then the server component can run progress and problems **in parallel**:
```ts
const [progress, problems] = await Promise.all([...]);
```
Watch out: the visible-attempt and hidden-attempt rules
(`attemptLabels`, `progress > position` answer hiding) must behave identically
whichever form of the request was used.

Client state that must stay client: `problemsMap` mutations
(`updateProblemsMap`, `updateAnswer`), `reloadKey`, `collapsedPanel`,
`searchParams` reads. `useSearchParams` inside a client child of a server page
needs a `<Suspense>` boundary or the build fails.

### 2.5 Home page
`TaskBoard` owns the canvas, teacher edit mode and drag handling — heavily
stateful. Server-fetch `task_groups` / `task_cards` and progress, hydrate the
stores, leave all the editing client-side. Lowest priority: the home page is
mostly the first page loaded, so Phase 1 already fixes it.

---

## Phase 3 — Suspense polish

Wrap the slow part of each page in `<Suspense>` with the skeleton as fallback.
This streams the shell immediately so TTFB stays flat while content still
arrives without a flash. Do this only after each page works end to end —
Suspense boundaries are easy to add late and confusing to debug early.

---

## Things that will bite

- **Store hydration in an effect** — reintroduces the empty frame. Always
  hydrate during render.
- **Importing `serverApi.ts` from a client component** — build error, or worse,
  leaks `INTERNAL_API_URL` reasoning into the bundle.
- **`cookies()` opts the route into dynamic rendering.** That's intended, but
  it means no route is statically cached any more. Acceptable — every page is
  per-user anyway.
- **The `course_auth` cookie has no `Domain=` attribute** (`backend/app/auth/backend.py`),
  so it is host-only. Cookies ignore port, which is why `localhost:8000` and
  `localhost:3000` share it today. If frontend and backend ever move to
  different hostnames, both the middleware and every server fetch break. Same
  latent risk exists today; note it, don't fix it now.
- **COOP/COEP headers** in `next.config.ts` are for Pyodide and are unaffected.
- **`reactStrictMode: false`** means double-effect bugs won't surface in dev.
- Router cache keeps an RSC payload ~30s; after a mutation call
  `router.refresh()` or the user sees stale data.

## Order of work

0. compose env + `serverApi.ts` + `loading.tsx` + smoke test
1. layout/`AuthProvider` — measure the improvement here
2. `/theory`
3. `/exams`
4. `/tasks/[id]`
5. backend `batch`-by-coordinates, then the solve page
6. home page
7. Suspense pass

Rebuild and hard-refresh (Ctrl+Shift+R) between every step. Verify each page by
clicking through as both a teacher and a student — a teacher with a student
selected exercises the `student_id` paths the server fetch might skip.

---

# STATUS — implemented

## Done

**Phase 0 — plumbing**
- `docker-compose.yml`: runtime `INTERNAL_API_URL: http://backend:8000` on the frontend
  service (not a build arg, not `NEXT_PUBLIC_*`).
- `src/lib/utils/serverApi.ts`: `serverFetch` forwards the `course_auth` cookie by
  hand via `await cookies()`, `cache: 'no-store'`, falls back to
  `NEXT_PUBLIC_API_BASE_URL` so `npm run dev` outside Docker still works.
  `server-only` is not in the lockfile, so the guard is `next/headers` alone.
- `loading.tsx` added for `/theory`, `/exams` and the solve page.

**Phase 1 — auth head**
- `layout.tsx` is async and calls `loadBootstrap()` (`src/lib/server/bootstrap.ts`,
  wrapped in React `cache()` so pages can reuse it inside one request). It resolves
  `/users/me`, then `/users/students`, then fires progress + homework + tooltips +
  task-groups in one `Promise.all`.
- `StoreHydrator` seeds all five Zustand stores.
- `DataBootstrap` in `AppShell` now skips a load whose store is already populated,
  and still refetches when the teacher switches student.

**Phase 2 — pages**
- `/theory` → server component + `TheoryPageClient`.
- `/exams` → server component + `ExamsPageClient`.
- Solve page → server component + `ProblemPageClient`, fed by the new
  coordinate form of `/api/problems/batch` (`backend/app/schemas.py`,
  `_level_problem_ids` in `backend/app/routes/problems.py`). `problem_ids` still
  works and is what the client reload path uses.

## Deviation from the plan — read this before extending

The plan said to hydrate the stores **during render**. That is wrong here and was
not done. Zustand stores created with `create()` live at module scope, and on the
server that module is shared by every request — hydrating during render would
write one user's progress into another user's SSR pass. `StoreHydrator` therefore
hydrates in a **pre-paint layout effect** (`useLayoutEffect`, swapped for
`useEffect` on the server so React does not warn). Layout effects never run on the
server, so there is no leak, no hydration mismatch, and still no painted empty
frame.

The consequence: components that read a store render empty in the server HTML.
Data reaches them at hydration, with no network call.

## Deliberately not done

- **`/tasks/[id]` and `/` were not converted to props.** Both read the shared
  progress store, which Phase 1 now fills before paint, so their in-app flash is
  already gone. Converting them means threading progress, homework and role as
  props through `VariationGrid`, `Medal`, `TaskBoard` and `TooltipTarget` — a
  large refactor whose only remaining benefit is cold load.
- **No root `loading.tsx`.** The root layout awaits, so a root `loading.tsx` would
  not cover it. Making the shell paint before the bootstrap resolves needs the
  Suspense pass below.
- **Phase 3 (Suspense streaming) not done.** Cold load blocks on `loadBootstrap()`
  (~100–200ms of parallel server-side fetches). If that ever feels slow, this is
  the thing to do: move the four heavy fetches out of the layout into a
  `<Suspense>`-wrapped server component.

## Verified

- Coordinate and `problem_ids` forms of `/api/problems/batch` return byte-identical
  payloads, for a student and for a teacher (hidden nodes included).
- Playwright, logged in as a teacher: home → theory → exams → home → solve page →
  F5 on the solve page. No «Загрузка...», no "Loading task data", no console
  errors, and **zero** client calls to `/users/me`, `/users/*/progress`,
  `/api/tooltips`, `/api/task-groups`, `/api/theory/slides`, `/api/tests/board` or
  `/api/problems/batch`.
- Teacher switching student still refetches progress + homework, on the home page
  and on the solve page.
- Login from a clean context still works (the cookie must reach the browser, so it
  stays client-side; the stores then fill through the old client path).
