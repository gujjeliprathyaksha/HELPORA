# Helpora

Helpora is a multi-user student portfolio and career platform. The application
uses React + Vite, Express, MongoDB, and Mongoose.

## Requirements

- Node.js 20 or newer
- npm
- MongoDB Community running locally or a MongoDB Atlas URI

The existing `helpora.db` file is the supplied project brief, not a SQLite or
MongoDB database. MongoDB data is stored in the `helpora` database configured
by `MONGODB_URI`.

## Start locally

1. Create `backend/.env` from `backend/.env.example`.
2. Set `MONGODB_URI` to your local MongoDB or Atlas URI.
3. Generate a long random `JWT_SECRET` and set `CLIENT_URL` and
   `FRONTEND_BASE_URL` to the frontend origin. For desktop-only local use, this
   can be `http://127.0.0.1:5173`.
4. Create `frontend/.env` and set `VITE_PORTFOLIO_URL` to the same frontend
   origin.
5. From the project root, install all three package sets:

   ```powershell
   npm install
   npm --prefix backend install
   npm --prefix frontend install
   ```

6. Start the frontend and backend together:

   ```powershell
   npm run dev
   ```

7. Open <http://127.0.0.1:5173>. API health is at
   <http://127.0.0.1:5000/api/health>.

### Scan QR codes from a phone

For local phone testing, use the computer's Wi-Fi/Ethernet IPv4 address rather
than `localhost` or `127.0.0.1`. Set `VITE_PUBLIC_APP_URL` and
`VITE_PORTFOLIO_URL` in `frontend/.env`, and both `FRONTEND_BASE_URL` and
`CLIENT_URL` in `backend/.env`, to the same origin, for example
`http://<computer-LAN-IP>:5173`. Vite listens on `0.0.0.0` and proxies `/api`
to the backend; the backend CORS allowlist uses `FRONTEND_BASE_URL`. Connect
the phone to the same Wi-Fi and scan the application QR or open
`http://<computer-LAN-IP>:5173` in its browser. Allow the frontend port through
the computer's firewall if prompted. If the LAN URL isn't configured, the QR
card remains visible and explains how to set it; no placeholder QR is shown.

For a deployed app, use its actual HTTPS frontend origin in all settings. Do
not use a placeholder domain. QR sharing is available only for approved,
published portfolios.

The public landing page provides one Students Portfolio application QR. Set
`VITE_PUBLIC_APP_URL` to the exact public HTTPS production frontend origin in
the frontend deployment environment before building/deploying. In production,
the QR can use the current site origin only when it passes public HTTPS and
preview/placeholder validation. Localhost, private network, test, and preview
destinations are rejected. The QR opens the landing page root, and its
displayed link is the same URL encoded in the code.

## First account and admin

Student accounts are provisioned by an authorized administrator through
`POST /api/admin/users`; students then sign in at `/login`. The landing page
does not offer open self-registration. Admin-issued onboarding links remain
available for invitation-based setup. To create the initial administrator, set
`ADMIN_NAME`, `ADMIN_EMAIL`, and a unique
`ADMIN_PASSWORD` of at least 12 characters in a temporary local shell and run
`npm --prefix backend run seed:admin`. The one-time command refuses to create
a second admin. Never commit `.env` files or credentials.

For platform-administrator control, set `OWNER_NAME`, `OWNER_EMAIL`, and a unique
`OWNER_PASSWORD` of at least 16 characters, then run
`npm --prefix backend run seed:owner`. The one-time command refuses to create
a second platform administrator. This account has the `admin` role plus the
`isPlatformOwner` capability, and can provision admins and assign module
permissions from the Control Room. Admin permissions are checked on every
protected API request; existing admin accounts retain their legacy access
until a platform administrator explicitly scopes them.

To migrate existing accounts with the legacy `owner` role, first back up the
database, set `MONGODB_URI` to the intended database, then run
`npm --prefix backend run migrate:owner-role`. This converts those accounts to
`admin` and preserves their elevated access with `isPlatformOwner: true`.

## Implemented features

- Admin-provisioned student login, password hashing, signed bearer tokens, and
  authenticated routes.
- Private admin-managed student academic records for department, course, year,
  batch, and semester, visible to the assigned student and authorized admins.
- Registration-time exact-name duplicate candidates with permission-gated admin
  review, an audit trail, and no automatic account merging.
- Private-by-default profile/contact visibility and an admin approval workflow.
- Owner-scoped CRUD for skills, projects, education, certifications,
  experience, fellowships, achievements, social links, career preferences,
  blog articles, testimonials, and learning goals. Projects support case-study sections;
  articles support draft/published state, tags, excerpts, and featured image URLs.
- Portfolio submission history, administrator approval/rejection with feedback,
  student/admin notifications, and audit entries.
- Public portfolios and downloadable resumes limited to approved, published,
  publicly visible information.
- Private PDF resume upload, replacement, download, visibility, and deletion
  (maximum 5 MB; stored in `backend/uploads/resumes`), with MongoDB download
  counts.
- Profile-backed resume builder with editable section order/visibility, three
  preview templates, private version snapshots, and PDF export. Existing
  uploaded-resume workflows remain available.
- Admin-authored timed multiple-choice assessments with student assignments,
  backend deadline validation and scoring, attempt history, and skill results.
- Authenticated portfolio dashboard statistics for projects, skills, unique
  daily portfolio visitors, resume downloads, and published articles. Visitor
  identifiers are HMAC-hashed and deduplicated per owner/day; raw IP addresses
  and user-agent values are not stored.
- Password reset with expiring, single-use hashed tokens. SMTP must be
  configured to send reset links.
- Search/discovery limited to approved portfolios.
- Student/admin roles with platform-owner-managed, module-scoped admin permissions.
- Admin overview, student search, account enable/disable, submission review,
  recent administrator activity, and dynamic platform categories/sections/
  announcements/feature flags.
- Admin Control Center with date-filtered database metrics, searchable and
  paginated student/admin accounts, account activation/deactivation/suspension,
  user details and login summaries, authentication activity, active session
  revocation, security summaries, registration/login analytics, read-only audit
  history, notification preferences, and an authenticated server-sent event
  notification stream.
- Authentication telemetry stores masked account identifiers, HMAC hashes and
  coarse browser/device categories. It never logs passwords, OTPs, raw IPs,
  bearer tokens, or session secrets. Admin notification email is optional and
  reuses the backend SMTP settings described below.
- Authenticated AI Portfolio Studio with six focused writing tools (About,
  headline, project description, resume summary, skills summary, and career
  description), per-user daily quotas, and backend-only Gemini integration.
  Drafts remain editable and are saved only after user approval. Configure
  `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_DAILY_REQUEST_LIMIT`, and
  `AI_WRITING_RATE_LIMIT_PER_MINUTE` in `backend/.env`; never put provider
  credentials or system instructions in frontend configuration.
- A reduced-motion-aware, skippable cinematic PORTFOLIO intro on fresh loads;
  internal navigation does not replay it.
- Responsive web UI with account, profile, content, public, discovery, admin,
  notification, resume, and password recovery screens. Portfolio management
  includes local search, visibility filtering, sorting, and payload preview;
  public profiles use section emblems, skill proficiency displays, a data-backed
  career timeline, practice-date calendar, and per-profile SEO metadata.

## API outline

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- `GET/PATCH /api/profile`
- `GET /api/dashboard/overview`
- `GET /api/ai/status` (authenticated provider configuration and daily usage)
- `POST /api/ai/write` (authenticated, rate- and quota-limited writing draft)
- `POST /api/profile/submit`, `GET /api/profile/submissions`
- `GET/POST /api/items/:type`
- `PATCH/DELETE /api/items/:type/:id`
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`
- `GET/POST /api/resume`, `PATCH /api/resume/visibility`,
  `GET /api/resume/download`, `DELETE /api/resume`
- `GET/PUT /api/resume/builder`, `GET/POST /api/resume/builder/versions`,
  `GET /api/resume/builder/versions/:id`
- Assessments: `GET /api/intelligence/assessments`,
  `POST /api/intelligence/assessments/:id/start`,
  `PATCH /api/intelligence/assessments/attempts/:id/answer`,
  `POST /api/intelligence/assessments/attempts/:id/submit`
- Admin assessments: `GET/POST /api/intelligence/admin/assessments`,
  `PUT /api/intelligence/admin/assessments/:id`,
  `GET /api/intelligence/admin/assessments/:id/results`
- `GET /api/public/:slug` (also `/api/portfolio/:slug`)
- `GET /api/public/:slug/resume`
- `GET /api/discovery`
- Admin: `GET /api/admin/overview`, `GET /api/admin/users`,
  `GET /api/admin/users/:id`, `PATCH /api/admin/users/:id/status`,
  `GET /api/admin/submissions`, `GET /api/admin/activity`,
  `PATCH /api/admin/submissions/:id/review`, `GET/PUT /api/admin/config`
- Admin Control Center: `GET /api/admin/control/overview`,
  `GET /api/admin/control/users`, `GET /api/admin/control/users/:id`,
  `PATCH /api/admin/control/users/:id/status`,
  `GET /api/admin/control/login-activity`,
  `GET /api/admin/control/sessions`,
  `DELETE /api/admin/control/sessions/:id`,
  `GET /api/admin/control/security`,
  `GET /api/admin/control/analytics`,
  `GET /api/admin/control/notifications`,
  `GET /api/admin/control/notifications/stream` (SSE),
  `GET/PUT /api/admin/control/notification-preferences`,
  `GET /api/admin/control/audit-logs`
- Owner: `GET/POST /api/admin/admins`,
  `PATCH /api/admin/admins/:id/permissions`

Every private resource is scoped to the authenticated user on the server.
Portfolio item types and request fields are validated, request bodies are
size-limited, and public endpoints omit private contact details and private
items.

## Student and administrator workflows

1. Students register, edit their profile and portfolio sections, and can upload
   an optional PDF resume. Content remains private unless individually marked
   public and the portfolio is approved.
2. Students save a professional headline and about section, add at least one
   public portfolio item, then submit for review from Profile Settings.
3. Admins sign in using the seeded admin account and review submissions in the
   Admin dashboard. Approval publishes the portfolio; rejection requires a
   reason and notifies the student.
4. Editing a published or pending portfolio withdraws any pending review and
   makes the portfolio private until it is submitted and approved again.
5. Students can review notifications, respond to rejection feedback, and
   resubmit. Existing submissions remain in the history.

## Configuration and safe updates

- Add configuration values through the admin panel where the existing
  `PlatformConfig` supports them.
- Keep secrets in environment variables. Resume files are stored outside the
  database under `backend/uploads`; production deployments must use persistent,
  access-controlled storage and backups for this directory.
- For password recovery, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
  `SMTP_PASSWORD`, `MAIL_FROM`, and `CLIENT_URL` in `backend/.env`. Without
  SMTP, the recovery API reports that recovery is unavailable and admin email
  notifications remain disabled. Per-admin in-app notification preferences do
  not require SMTP.
- AI writing uses the configured Gemini API from the backend only. Create a
  Gemini API key in [Google AI Studio](https://aistudio.google.com/app/apikey),
  set `GEMINI_API_KEY` in `backend/.env`, and restart the backend. Optionally
  set `GEMINI_MODEL` (defaults to `gemini-3.8-flash`). Do not expose the key or
  system instructions through Vite variables or share the key in the application. Each user
  receives an independent daily allowance set by `AI_DAILY_REQUEST_LIMIT`
  (default 20) and a per-user request rate cap set by
  `AI_WRITING_RATE_LIMIT_PER_MINUTE` (default 10/minute). A real provider key is
  required to generate drafts; the API does not provide mock responses.
- Run backend regression tests and the frontend production build after updates.

## Developer extension guide

1. **Add a dashboard section:** define its item fields and validation in
   `backend/src/controllers/itemController.js`; add its `PortfolioItem` type
   and `PlatformConfig.sections` key; then add the student form and navigation
   in `frontend/src/pages.jsx`. Public output must pass the server-side public
   and section-visibility filters.
2. **Add a backend API:** implement business logic in a controller/service,
   validate request data with Joi, and register the route in
   `backend/src/routes/api.js`. Use `authenticate`, `requireRole`, and
   owner-scoped database queries for protected data.
3. **Add a database field:** add an optional or defaulted Mongoose schema field,
   update Joi validation and the relevant UI, then add a focused test. For
   data transformations, write and review a one-off migration; never remove
   existing data automatically.
4. **Add a user role:** update the `User.role` enum, define backend
   authorization rules, and add an explicit provisioning path. Do not treat
   frontend route guards as security boundaries. Admins can be assigned
   `analytics:read`, `audit:read`, `content:manage`, `media:manage`,
   `platform:manage`, `portfolio:review`, `users:manage`, and `users:read`.
5. **Add a portfolio theme:** extend the `StudentProfile.theme` schema and
   validation, add the theme selector in Profile Settings, and implement its
   public rendering/styles in `frontend/src/pages.jsx` and `styles.css`.
6. **Update a module:** trace its API, schema, frontend form, public projection,
   and tests before editing. Keep unrelated modules unchanged and maintain
   backward-compatible API shapes where practical.
7. **Configure the app:** copy `backend/.env.example` to `backend/.env`, set
   MongoDB/JWT/client settings, and configure SMTP for password recovery.
   Never commit credentials.
8. **Deploy an update:** back up MongoDB and resume storage, deploy reviewed
   code, set production environment variables, run tests/build before rollout,
   verify health and key workflows, and retain the prior deployment/backup for
   rollback.

## Existing-data note and known gaps

No existing MongoDB portfolio content is deleted by these changes. Profiles
created before approval fields existed are not automatically considered
approved; an administrator must review/resubmit them before they reappear
publicly. This avoids treating a student's former self-publication flag as
admin approval.

The resume builder and assessment workflows are implemented, but the wider
advanced specification remains in progress. Academic-record management,
Excel import, database backup/restore, and project task/deadline management
are not implemented. Job application tracking, certificate/skill review,
learning goals, and event-driven email notifications are partial and do not
cover every requested workflow. Admin email delivery requires SMTP
configuration; delivery failures are logged by the backend but there is no
delivery-history page. Authentication analytics are event counts (not unique
users); suspicious-login alerts currently detect repeated attempts sharing an
identifier or client IP hash. Feature flags are configuration only; enabling a
flag does not create the corresponding module. Persistent production file
storage must be configured by the deployer.

## Verification

```powershell
npm run build
npm test
npm --prefix frontend run build
```
