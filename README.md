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
3. Generate a long random `JWT_SECRET` and set `CLIENT_URL=http://127.0.0.1:5173`.
4. From the project root, install all three package sets:

   ```powershell
   npm install
   npm --prefix backend install
   npm --prefix frontend install
   ```

5. Start the frontend and backend together:

   ```powershell
   npm run dev
   ```

6. Open <http://127.0.0.1:5173>. API health is at
   <http://127.0.0.1:5000/api/health>.

## First account and admin

Create a student account from the registration screen. To create the initial
administrator, set `ADMIN_NAME`, `ADMIN_EMAIL`, and a unique
`ADMIN_PASSWORD` of at least 12 characters in a temporary local shell and run
`npm --prefix backend run seed:admin`. The one-time command refuses to create
a second admin. Never commit `.env` files or credentials.

## Implemented features

- Student registration/login, password hashing, signed bearer tokens, and
  authenticated routes.
- Private-by-default profile/contact visibility and an admin approval workflow.
- Owner-scoped CRUD for skills, projects, education, certifications,
  experience, fellowships, achievements, social links, and career preferences.
- Portfolio submission history, administrator approval/rejection with feedback,
  student/admin notifications, and audit entries.
- Public portfolios and downloadable resumes limited to approved, published,
  publicly visible information.
- Private PDF resume upload, replacement, download, visibility, and deletion
  (maximum 5 MB; stored in `backend/uploads/resumes`).
- Password reset with expiring, single-use hashed tokens. SMTP must be
  configured to send reset links.
- Search/discovery limited to approved portfolios.
- Admin overview, student search, account enable/disable, submission review,
  and dynamic platform categories/sections/announcements/feature flags.
- Responsive web UI with account, profile, content, public, discovery, admin,
  notification, resume, and password recovery screens.

## API outline

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- `GET/PATCH /api/profile`
- `POST /api/profile/submit`, `GET /api/profile/submissions`
- `GET/POST /api/items/:type`
- `PATCH/DELETE /api/items/:type/:id`
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`
- `GET/POST /api/resume`, `PATCH /api/resume/visibility`,
  `GET /api/resume/download`, `DELETE /api/resume`
- `GET /api/public/:slug` (also `/api/portfolio/:slug`)
- `GET /api/public/:slug/resume`
- `GET /api/discovery`
- Admin: `GET /api/admin/overview`, `GET /api/admin/users`,
  `GET /api/admin/users/:id`, `PATCH /api/admin/users/:id/status`,
  `GET /api/admin/submissions`,
  `PATCH /api/admin/submissions/:id/review`, `GET/PUT /api/admin/config`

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
  SMTP, the recovery API reports that recovery is unavailable.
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
   frontend route guards as security boundaries.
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

Email verification, project/profile image uploads, editable user roles and
permissions, platform-wide announcement notifications, and the optional AI,
analytics, recruiter, job-listing, and collaboration modules are not
implemented. Feature flags are configuration only; enabling a flag does not
create the corresponding module. SMTP delivery and persistent production file
storage must be configured by the deployer.

## Verification

```powershell
npm run build
npm test
npm --prefix frontend run build
```
