# PlacementTrack — Project Progress

## Phase 1: Initial project setup

**Completed.** The original responsive HTML, CSS, and JavaScript prototype is preserved in `prototype/`.

## Phase 2: React setup and frontend architecture

**Completed.** `frontend/` uses React, Vite, React Router, and the shared CSS design system. The public PlacementTrack landing page is at `/`; it is a compact single-screen desktop hero with an illustrative dashboard preview. The authenticated application routes, login, and signup remain separate. The workspace dashboard now has its own `/dashboard` route.

## Phase 3: Complete frontend development

**Completed.** The public marketing landing page, dashboard, DSA question bank/tracker, independent coding practice and personal playground, daily goals, projects, internships, and analytics views and reusable forms are implemented. Existing browser-local records remain available for backup; application CRUD no longer reads or writes them.

## Phase 4: Node.js and Express backend

**Completed.** The Express API includes authenticated CRUD endpoints for the four record collections, dashboard and analytics endpoints, validated Judge0 proxy endpoints, CORS, request IDs, and centralized errors. Tests use an in-memory repository and mocked Supabase Auth for deterministic API checks.

## Phase 5: Supabase and PostgreSQL

**Schema integration is implemented; no remote schema/data SQL was issued in the final verification pass.** A previous read-only catalog verification recorded PostgreSQL 17 (`server_version_num` 170012), existing `daily_goals` and `projects`, and absence of the checked Phase 7 objects. The latest read-only migration registry confirms the initial migration applied and both Phase 7 migrations pending. The backup listing reports no backups and PITR disabled; no migration or remote record change was made.

The backend uses the verified bearer token and request-scoped Supabase client; the repository applies the authenticated owner ID and database RLS remains authoritative. A live end-user authenticated API CRUD request was not performed. A read-only backup listing returned no listed backups and PITR disabled, so no recovery point was verified; the migration must remain unapplied until recovery is established. The migration file is non-idempotent, so any future partial-application check must be reconciled before retry.

## Phase 6: Full-stack integration

**Implementation complete; comprehensive and live verification remains deferred to Phase 8.**

- Supabase Auth client configuration, signup/login pages, session restoration, protected routes, and local sign out are implemented. Invalid or missing API sessions clear the local session so protected routes return to login.
- A centralized API service attaches the current access token, serializes JSON, surfaces API, HTTP, and network errors, and coalesces duplicate in-flight GET requests.
- Coding Practice calls authenticated backend endpoints; source code is forwarded to Judge0 only when the backend execution service is configured.
- DSA, goals, projects, and internship record lists and CRUD use the Express API. Dashboard and Analytics use the corresponding backend endpoints.
- Browser `localStorage` is no longer an application data source. If the legacy store exists, the signed-in workspace offers a JSON backup download without deleting or uploading the browser copy.
- Frontend and backend Supabase URL configuration accepts only a bare project origin. The frontend requires a local `frontend/.env` configured from `frontend/.env.example`. The Email Auth provider and local redirect URL must be enabled in the Supabase Dashboard.
- Local test/build checks are recorded below with the latest run. Prior browser smoke checks used synthetic sessions and mocked APIs; they do not prove live authentication, Supabase CRUD, or Judge0 execution. A first attempt to start a second Vite dev server was stopped because an existing process held the workspace lock; that lock was not bypassed. Real signup/login, session restoration with a real user, and live authenticated CRUD/API calls remain unverified; no test account or production records were used.

## Phase 7: Advanced features

**Partially completed — advanced application features are implemented where the existing schema supports them; migration-dependent goal priority and project history remain blocked. The pending migration was inspected using read-only verification only and was not applied.**

- DSA analytics now groups real records by topic and difficulty, calculates solved percentages, identifies weak topics only when a topic has at least three tracked problems and a solve rate below 50%, and returns a 30-day solved/attempted timeline.
- Activity streaks use distinct local calendar dates and exclude future dates and equal-progress baselines. Solved/attempted DSA problems, completed goals, actual project progress changes, and submitted applications count as activity. Dashboard summary includes current/longest streaks, total active days, a 30-day calendar, and weekly consistency.
- Weekly (Monday–Sunday) and monthly reports calculate DSA solved, goal completion timestamp, project progress changes, submitted applications, consistency, overall current preparation progress, and prior-period comparisons only where prior-period records exist. Project progress change is unavailable (`null`) when the selected period is not fully covered by recorded project history.
- Internship follow-ups now use a shared classifier for overdue, due-today, and upcoming (next 14 days) follow-ups; terminal Selected/Rejected/Withdrawn applications are excluded.
- Dashboard now presents overdue, due-today, and upcoming (next seven days) pending goals separately, with title and due date. Goal priority is only ranked/displayed when the database confirms it exists; no Medium fallback is represented as saved. Without the Phase 7 priority column, daily goal CRUD remains available and priority controls are hidden.
- Recent activity includes ordinary record updates plus actual recorded project progress changes. It is explicitly not a complete event log.
- Tracker lists now use authenticated server-side search, filters, sorting, and 25-record pagination. CSV export is available for each tracker and an overall progress report.
- Dashboard and report paths now treat project progress history as an optional section when the specific missing-schema error is returned, and include explicit availability metadata rather than failing all summary data or presenting unknown changes as zero.
- Read-only schema capability endpoints report whether goal priority and extended internship fields are available. Project history is reported separately from current project records; missing history does not invent a progress change or disable other dashboard/analytics data.
- The DSA tracker includes 28 original questions (12 Easy, 16 Medium, no Hard questions yet) across Arrays, Strings, Hashing, Searching, Sorting, Two Pointers, Sliding Window, Linked Lists, Stacks, Queues, Binary Search, Recursion, Backtracking, Trees, BST, Heaps, Graphs, Greedy, Dynamic Programming, and Bit Manipulation. Search/filter and in-DSA detail views are implemented. Solved/Attempted progress uses the authenticated `dsa_problems` table. Since the current schema has no independent bookmark field, bookmarks are saved in browser storage keyed by signed-in account and can coexist with progress states; they do not sync across browsers. Existing legacy Pending records are copied to the local bookmark set once and retained rather than deleted. An unbookmarked legacy row remains visible as Pending.
- Coding Practice uses a separate six-question collection and remains independent from DSA Tracker. Selecting an exercise stays in its own workspace. The Personal Playground now provides editable C, C++, Java, Python, and JavaScript boilerplates, confirmation before replacing changed editor contents, and explicit Save as new, Load, Save changes, Rename, and Delete actions for account-keyed local snippets. Boilerplates and snippets remain separate; snippets are not server-synced. Monaco supports custom stdin, reset/clear controls, and output/error panels. C maps to Judge0 language ID 50. Execution remains an authenticated Judge0 proxy; the Express server never executes submitted code. No provider credentials are configured. Piston's official public API documentation now excludes portfolio projects and requires authorization; self-hosting adds Docker infrastructure, so the demo leaves execution disabled rather than adopting an unverified or paid service.
- Internship application CRUD, company/role/status filtering, application/follow-up sorting, delete confirmation, follow-up highlighting, and status counts continue to use existing fields. The separate additive migration `20261206000100_phase7_internship_details.sql` and end-to-end code for job description, location, work mode, stipend/currency, new filters/sorts, and `Withdrawn` are prepared. The UI offers the extended fields only after an authenticated, read-only schema capability check confirms they exist. Neither this migration nor the pending Phase 7 productivity migration was applied.
- Migration `supabase/migrations/20261205000100_phase7_productivity.sql` remains pending. Read-only catalog verification found no Phase 7 objects or partial application. The backup listing returned no backups and PITR disabled, so a recovery point is not verified; **do not apply the migration** until a recoverable backup/point is confirmed. Existing project history cannot include changes that were never recorded.
- The new internship migration is also local-only and guarded against pre-existing/partial schema state. It adds columns with legacy-safe defaults/nullability, preserves all existing records/statuses, does not alter RLS policies, and expands the existing status constraint. The remote database was not changed.
- Dashboard and Analytics share a read of optional project-progress history. The repository previously mapped PostgreSQL missing-object codes but not PostgREST `PGRST204`/`PGRST205`; a missing Phase 7 history table could therefore become a generic database failure instead of the existing optional-history fallback. Those PostgREST codes now map to the explicit schema-update error that the fallback handles. API regression coverage verifies both endpoints return available empty-data summaries when the optional history table is missing. This diagnosis is verified against the local code and mocked API, not a live Supabase response.
- The public landing page was checked in a local browser at 1366×768, 1440×900, 390×844, and 320×700; all four sizes had no vertical or horizontal overflow. A direct unauthenticated request to a protected coding route redirected to login as expected. Live authenticated CRUD, remote database writes, and external Judge0 execution were not performed.
- Internship sample records are an explicit opt-in only: a confirmation is required, six fictional records use only schema-supported fields/statuses, records are created through the signed-in user's authenticated API, and note markers prevent duplicates on retry. No sample records were created during development.
- Remaining schema limitations: daily-goal priority sorting/persistence and project-change history remain unavailable until the pending productivity migration is applied; dedicated internship fields and Withdrawn remain unavailable until the new migration is approved/applied. No verified recovery point currently exists, so both migrations remain unapplied.

## Phases 8–10

- **Phase 8: Testing and security — Partially completed.** Current local backend tests pass (33/33) and frontend tests pass (24/24). The frontend production build succeeds, with Vite's advisory that the minified JavaScript bundle exceeds 500 kB. Browser checks loaded the dashboard, analytics, DSA, coding practice, goals, projects, and internships in an existing signed-in session; dashboard access persisted after reload. The editor switched across all five languages and Run remained disabled without a provider. A mobile tracker-table overflow was fixed with layout containment; 390px and 320px checks confirm the page fits while the table remains scrollable. Local API health, auth rejection, and exact-origin CORS checks passed. A read-only live Supabase Auth settings request returned HTTP 200 and confirmed email is enabled, but no signup/logout or data writes were attempted. Live authenticated CRUD/RLS, Judge0 execution, and independent security verification remain.
- **Phase 9: Deployment — Not started.**
- **Phase 10: Portfolio and interview preparation — Not started.**

## Run locally

Configure `frontend/.env` using `frontend/.env.example` and `backend/.env` using `backend/.env.example`. Keep actual environment files private.

In separate PowerShell terminals:

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

```powershell
cd backend
npm.cmd install
npm.cmd run dev
```

Run checks:

```powershell
cd frontend
npm.cmd test
npm.cmd run build
```

```powershell
cd backend
npm.cmd test
```

## Latest verification notes

- `frontend`: `npm.cmd test` — 24/24 passed.
- `backend`: `npm.cmd test` — 33/33 passed.
- `frontend`: `npm.cmd run build` — succeeded (132 modules); Vite reported a minified JavaScript chunk over 500 kB.
- Landing page browser checks at 1366×768, 1440×900, 390×844, and 320×700 — no vertical or horizontal overflow.
- Read-only Supabase CLI listings showed the initial schema migration applied, both Phase 7 migrations pending, no physical backups, and PITR disabled. No schema/data SQL, migration, or record write was issued.
- All five supported Judge0 language mappings were verified with a mocked provider. No Judge0 settings are configured in `backend/.env`, so no live execution was attempted. The Playground now distinguishes runtime/compile failures from other non-success execution statuses and displays partial output when available.
- The Playground now clearly states that execution is disabled without an approved sandboxed provider; language switching and local snippets remain usable. No paid service or unverified public endpoint was added.
- Supabase Auth settings returned HTTP 200 with the Email provider enabled. No signup/login, authenticated live account session, remote database CRUD/write, migration, or sample record insertion was performed.
