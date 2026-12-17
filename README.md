# PlacementTrack

PlacementTrack is a placement-preparation workspace built with React, Vite, an Express REST API, Supabase Auth, and Supabase PostgreSQL. Its public home page is at `/`; the authenticated workspace opens at `/dashboard`. The original HTML/CSS/JavaScript prototype remains available in `prototype/` with the current product branding.

## Technology stack

- **Frontend:** React, Vite, React Router, responsive CSS, and Monaco Editor.
- **Backend:** Node.js 20+ and Express REST APIs.
- **Authentication and database:** Supabase Auth and the existing Supabase PostgreSQL project, accessed through authenticated, user-scoped requests and RLS.
- **Code execution:** Optional backend-only Judge0-compatible proxy; no provider is required to use the editor or local snippets.

## Requirements

- Node.js 20 or newer
- npm
- The existing Supabase project with its initial schema migration applied (the Phase 7 migration is still pending)

## Database baseline and migration status

The existing Supabase project is the only database target. A previous read-only catalog verification recorded PostgreSQL 17 (`server_version_num` 170012), with `20261204000100_initial_schema.sql` applied and no partial Phase 7 objects. In the latest pass, the read-only migration registry reconfirmed the initial migration as applied and both Phase 7 migrations as pending. The backup listing returned no physical backups and PITR is disabled. Only read-only CLI migration/backup listings were used; no schema or data SQL, migration, or record modification was issued in this pass.

The pending Phase 7 productivity migration adds daily-goal priority and the RLS-protected `project_progress_history` table/trigger. A separate local-only internship migration, `20261206000100_phase7_internship_details.sql`, prepares the extended application fields and Withdrawn status. Until the schema changes are separately approved and applied, project history and internship extensions remain unavailable; goal priority is hidden unless the authenticated API confirms its database column. The dashboard and reports explicitly distinguish unavailable history from current project values. Neither migration is cleared to apply: a read-only Supabase backup listing returned no listed backups and reported PITR disabled, so no recovery point could be verified. The productivity migration is not idempotent, and the internship migration intentionally aborts if its preflight detects partial/existing objects; reconcile schema state and establish a recovery point before any future application.

The migration records a same-progress baseline for newly inserted projects and records later changes. It does not backfill existing projects; historical periods without complete recorded history remain unavailable. Existing project history therefore cannot be reconstructed before migration time.

Enable the Email provider in **Supabase Dashboard > Authentication > Providers**. In **Authentication > URL Configuration**, set the local Site URL to `http://localhost:5173` and allow `http://localhost:5173/login` as a redirect URL. Vite may use port 5174 if 5173 is occupied; when using that URL, also allow `http://localhost:5174/login` and use `http://localhost:5174` as the Site URL for that local session. Add the corresponding URLs when deploying in a later phase.

Use the bare Supabase project origin for both URL variables (for example, `https://<project-ref>.supabase.co`), without an API path, query, or fragment. The frontend uses only the Supabase Project URL and Publishable key. Never put a service-role key, database password, or other backend secret in frontend variables.

## Run the application locally

Run each service in its own PowerShell terminal.

### Frontend

```powershell
cd frontend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Set these variables in `frontend/.env` using the values from the Supabase Dashboard and the local backend URL:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_API_BASE_URL` (local default: `http://localhost:4000/api`)

Then run:

```powershell
npm.cmd install
npm.cmd run dev
```

Open the Vite URL, normally `http://localhost:5173`.

### Backend

```powershell
cd backend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `backend/.env`. `FRONTEND_ORIGIN` accepts a comma-separated list of exact origins; the example allows both Vite defaults, `http://localhost:5173` and `http://localhost:5174`, without allowing other origins. Then run:

```powershell
npm.cmd install
npm.cmd run dev
```

The API listens on `http://localhost:4000`. `GET /api/health` is public; all other endpoints require a valid Supabase access token. The backend verifies each bearer token, derives the owner from the verified user, and uses that user's JWT for database requests. The database RLS policies remain the ownership boundary.

## Authentication and data

- `/` is the public PlacementTrack product landing page. `/signup` creates an account using Supabase Auth. If email confirmation is enabled, confirm the email before signing in.
- `/login` signs in and continues to `/dashboard` by default; the Supabase client persists and restores the session. Protected workspace routes redirect unauthenticated visitors to login.
- Sign out clears the local Supabase session. When a protected API request receives a 401 or has no access token, the local session is cleared and protected routes return to login.
- DSA, goals, projects, and internship CRUD use the authenticated Express API. Dashboard and Analytics read their backend endpoints. Dashboard and Analytics do not fall back to fabricated account statistics.
- Tracker lists use server-side search, filters, sorting, and 25-record pagination. CSV downloads request the authenticated user's filtered records from the API.
- Goal priority and internship follow-up tracking are integrated with the dashboard. Analytics includes DSA topic/difficulty summaries, a weak-topic rule (at least three tracked problems and a solve rate below 50%), and DSA activity for the last 30 calendar days.
- Streaks count unique local calendar dates with a solved/attempted DSA problem, a completed goal, an actual project progress change, or an application not marked Interested. Equal-value project baselines and future dates are not counted as activity. Current streak includes today if active, otherwise it continues from yesterday; longest and total active days are based on recorded activity. Weekly consistency uses active days in the last seven local days.
- The dashboard separates overdue, due-today, and upcoming goals; upcoming goals are those due within the next seven days. Internship follow-ups separate overdue, due-today, and upcoming (next 14 days) items, excluding Selected, Rejected, and Withdrawn applications.
- Weekly reports use Monday–Sunday calendar weeks. Monthly reports use calendar months. Goal completion is counted for goals scheduled in the report period and completed by its `asOf` cutoff; goal activity dates use the completion timestamp. Timestamp dates are converted using the browser's IANA time zone. Reports are capped at the requested date and do not count future records as completed activity. Project progress history is only available from tracking start; reports return `null` for a project change when coverage is unavailable or incomplete, rather than presenting unknown history as zero.
- The dashboard's tracked-preparation percentage is the completion-equivalent sum of solved DSA problems, completed goals, and each project's progress fraction, divided by the total number of those tracked items. Internship pipeline records are shown separately rather than treated as completed work.
- Weekly and monthly summaries include the current overall preparation percentage as a snapshot; it is not a reconstruction of preparation state at a historical date.
- If the Phase 7 history table is missing, dashboard and overview requests can still return other data and mark project history unavailable. Current project values are kept distinct from historical changes that were never recorded. Daily goals remain usable without the Phase 7 priority column; priority controls are hidden unless the authenticated API confirms that column exists, and no default priority is presented as saved.
- Existing records in the old browser store are not uploaded or deleted automatically. If detected, the app offers a JSON backup download; the original browser copy remains unchanged.

## DSA question bank and coding practice

- The DSA tracker includes 28 curated interview-pattern questions: 12 Easy and 16 Medium, with no Hard questions yet. The set covers Arrays, Strings, Hashing, Searching, Sorting, Two Pointers, Sliding Window, Linked Lists, Stacks, Queues, Binary Search, Recursion, Backtracking, Trees, BST, Heaps, Graphs, Greedy, Dynamic Programming, and Bit Manipulation. Questions have original descriptions, examples, constraints, hints, and expected complexity.
- Search by title and filter by topic, difficulty, or progress. Opening a title displays its problem detail inside DSA Tracker; it does not navigate to Coding Practice. Solved and Attempted progress uses the authenticated `dsa_problems` table.
- The current schema has a single `Solved` / `Attempted` / `Pending` state per DSA record, but no independent bookmark field. Solved/Attempted progress stays in the authenticated database; bookmarks now live in browser storage keyed by the signed-in user and can coexist with a progress state. This browser-only bookmark list does not sync across browsers. Existing legacy Pending records are migrated to that list once and retained; if unbookmarked, the unchanged database row remains visible as Pending rather than being deleted or misrepresented.
- Coding Practice has its own six-exercise collection, independent of the DSA library. Selecting an exercise stays in the `/coding-practice?question=...` workspace. Its separate Personal Playground loads editable C, C++, Java, Python, and JavaScript boilerplates and supports explicit Save as new, Load, Save changes, Rename, and Delete actions for snippets saved in local browser storage keyed by signed-in user. Boilerplates are not snippets; snippets are not uploaded or synced to the server. Monaco provides syntax highlighting and line numbers. Both modes support custom stdin and display program output and compilation/runtime errors.
- Code is never run by the Express process. Execution is delegated to a configured Judge0-compatible service. Without backend Judge0 configuration, the Run button stays disabled and the API returns `CODE_EXECUTION_NOT_CONFIGURED`.

Code editing, language switching, and local snippet management work without a code-execution provider. Execution remains disabled until an authorized, sandboxed provider is configured on the backend. No provider is configured for this portfolio demo, and no code is sent while execution is disabled.

No hosted no-cost provider has been verified for this project. The [Piston public API documentation](https://raw.githubusercontent.com/engineer-man/piston/master/readme.md) says public access now requires authorization and excludes portfolio projects; self-hosting Piston requires Docker. The [official Judge0 CE RapidAPI listing](https://rapidapi.com/judge0-official/api/judge0-ce/pricing) currently shows per-use pricing (checked 2026-12-12). This project does not require or recommend purchasing a plan.

If you later select a provider, configure Judge0 only in `backend/.env`:

```dotenv
JUDGE0_API_URL=https://judge0-ce.p.rapidapi.com
JUDGE0_API_KEY=your-server-side-key
JUDGE0_API_HOST=judge0-ce.p.rapidapi.com
```

`JUDGE0_API_URL` must be a service origin (HTTPS, or localhost HTTP for development); the API key and host are optional for a self-hosted service. The frontend must never contain Judge0 credentials. The backend uses Judge0 language IDs 50 (C), 54 (C++), 62 (Java), 63 (JavaScript), and 71 (Python); verify the IDs if using a differently configured Judge0 catalog. Requests are authenticated and validated, with source/input length limits, a per-user execution limit, concurrency caps, CPU/memory limits, and bounded request/poll timeouts. Review the external service's data handling before sending code to it. No Judge0 URL or credentials are configured in the local backend environment, so live execution is not currently available or verified.

For a RapidAPI setup, obtain the service URL, host, and API key from the Judge0 CE API listing and your RapidAPI application's API details. Copy values only into `backend/.env`; never paste a key into frontend variables, source control, or support logs. The backend adapter sends `X-RapidAPI-Key` and `X-RapidAPI-Host` when configured. If a provider requires a different authentication scheme or API path, this adapter does not currently support it.

## Internship tracker and current schema limits

The current remote database supports company, role, application date and URL, status (`Interested`, `Applied`, `Assessment`, `Interview`, `Selected`, `Rejected`), notes, and follow-up date. The tracker provides authenticated CRUD, search/filter/sort, follow-up highlighting, delete confirmation, and total/interview/selection/rejection counts. An optional, confirmed sample loader creates six fictional records through the signed-in user's API; each is explicitly labelled `SAMPLE`, duplicate-aware, and removable through normal CRUD. It never writes automatically.

Dedicated job description, location, work mode, stipend, and a `Withdrawn` status are not in the current remote schema. A separate additive migration is prepared at `supabase/migrations/20261206000100_phase7_internship_details.sql`; it adds `job_description text NOT NULL DEFAULT ''`, `location text NOT NULL DEFAULT ''`, nullable `work_mode text` constrained to `Remote`, `On-site`, or `Hybrid`, nullable non-negative `stipend_amount numeric(12,2)`, and `stipend_currency text NOT NULL DEFAULT ''` constrained to a three-letter uppercase code when an amount is present. It expands the current status constraint to include `Withdrawn`, preserves the existing RLS policies, and adds user/location and user/work-mode indexes. The migration has not been applied. The internship UI checks schema capabilities and keeps existing fields usable while the added fields/status are unavailable. The remote project has no verified backup or PITR recovery point, so do not apply either this migration or the pending Phase 7 migration until a recoverable point is established and execution is explicitly approved.

## REST API

All endpoints are prefixed with `/api`. Successful responses use `{ "success": true, "data": ... }`. Errors use `{ "success": false, "error": { "code": "...", "message": "...", "details": [] }, "requestId": "..." }`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | API liveness |
| GET | `/api/code/status` | Authenticated status of the configured Judge0 execution service |
| POST | `/api/code/execute` | Authenticated, validated source/stdin submission to Judge0 |
| GET | `/api/dashboard/summary?date=YYYY-MM-DD&timezone=IANA_ZONE` | Dashboard statistics, streak, task schedule, follow-ups, project-history availability, and recent activity |
| GET, POST | `/api/dsa` | List or create DSA problems |
| GET, PUT, DELETE | `/api/dsa/:id` | Read, update, or delete a problem |
| GET, POST | `/api/goals` | List or create daily goals |
| GET | `/api/goals/capabilities` | Read-only check for database-backed goal priority availability |
| GET, PUT, DELETE | `/api/goals/:id` | Read, update, or delete a goal |
| GET, POST | `/api/projects` | List or create projects |
| GET, PUT, DELETE | `/api/projects/:id` | Read, update, or delete a project |
| GET, POST | `/api/internships` | List or create internship applications |
| GET | `/api/internships/capabilities` | Read-only check for the additive internship fields |
| GET, PUT, DELETE | `/api/internships/:id` | Read, update, or delete an application |
| GET | `/api/analytics/overview?date=YYYY-MM-DD&timezone=IANA_ZONE` | Combined dashboard and module analytics |
| GET | `/api/analytics/dsa?date=YYYY-MM-DD&timezone=IANA_ZONE` | DSA totals, weak topics, activity, and topic/difficulty breakdowns |
| GET | `/api/analytics/goals?date=YYYY-MM-DD` | Seven-day daily-goal history |
| GET | `/api/analytics/internships?date=YYYY-MM-DD` | Application counts and overdue, due-today, and upcoming follow-ups |
| GET | `/api/analytics/reports/weekly?date=YYYY-MM-DD&timezone=IANA_ZONE` | Weekly productivity report and available previous-period comparison |
| GET | `/api/analytics/reports/monthly?date=YYYY-MM-DD&timezone=IANA_ZONE` | Monthly productivity, topic/difficulty, project, and application report |

Dashboard summaries include `taskSchedule` buckets for overdue, due-today, and upcoming goals (next seven days), and separate overdue, due-today, and upcoming follow-up arrays. The internship analytics endpoint uses the same follow-up classifier. Weekly/monthly reports include an `asOf` date, a current overall-preparation snapshot, and project-history availability/completeness metadata; `projectProgressChange` is `null` when the selected period cannot be reconstructed from available history.

List endpoints accept `q`, resource-specific filters, `sortBy`, and `sortOrder`. Supplying `limit` and `offset` returns a page with total count; the supported page size is 1–100. The frontend displays 25 records per page. Unknown fields, unsupported sort fields, and invalid values are rejected by the backend. CSV export and the overall progress-report export use only the authenticated user's API data.

## Verification

Run the automated checks:

```powershell
cd backend
npm.cmd test
```

```powershell
cd frontend
npm.cmd test
npm.cmd run build
```

Signup and login against Supabase require a configured frontend `.env`, an enabled Auth provider, and a test email/account. Automated tests use local mocks/in-memory repositories; they do not prove live CRUD or RLS behavior. Recent read-only checks confirmed the Auth settings endpoint responds and email is enabled, while the migration registry reports both Phase 7 migrations pending and the backup listing reports no backups/PITR. No remote record write or migration was performed.

Latest verification: backend tests passed (33/33), frontend tests passed (24/24), and the frontend production build succeeded with Vite's advisory for a minified chunk above 500 kB. Local browser checks loaded the dashboard, analytics, DSA, coding practice, goals, projects, and internships in an existing signed-in session; the dashboard remained accessible after reload. All five Playground language selections worked and Run stayed disabled without a provider. The mobile tracker-table scroller was verified at 390px and 320px: the page fits the viewport and the table remains horizontally scrollable. No signup, logout, authenticated record writes, database CRUD verification, migration application, or code execution was performed. See `PROJECT_PROGRESS.md` for current verification boundaries.
