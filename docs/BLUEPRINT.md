# Helpora Portfolio Platform Blueprint

## Architecture

Helpora remains a MERN application:

- **Frontend:** React 18, React Router, Vite, shared UI components, and one application-wide dark-teal, turquoise, and light-surface design system. Home uses the full teal portfolio hero; dashboards, management screens, public profiles, discovery, authentication, and CRM use purposeful layouts with shared tokens and components.
- **API:** Node.js and Express routes mounted under `/api`, with controllers, Joi request validation, authentication middleware, and Mongoose models.
- **Persistence:** MongoDB through Mongoose. Existing records remain in place; new capabilities extend existing collections or add collections without destructive migrations.

The public portfolio reads only approved, published profiles and public portfolio items. Owner dashboard routes use the authenticated student's identity and never accept a client-supplied owner ID. Platform administration is permission-gated on the server; the `owner` role has full access, while admin access is checked against assigned permissions.

## Data flows and boundaries

| Capability | Persistence and flow |
| --- | --- |
| Portfolio content, architecture, code examples, interview questions, and skill evidence | `PortfolioItem`, scoped by `userId` and `type`; existing item CRUD endpoints validate payloads. |
| Theme, translations, and brand settings | `StudentProfile`; owner profile API validates changes and public profile output localizes supported fields. |
| Contact CRM | `ContactMessage`; public submissions derive their owner from a published slug. Authenticated CRM reads and updates are scoped to the current student's profile. |
| Anonymous visitor journey | `PortfolioJourneyEvent`; session identifiers are HMAC-hashed, raw IP addresses are not stored, and records expire after 90 days. |
| Uptime history | `PortfolioUptimeCheck`; explicit checks report this API/database connection only. They do not fetch arbitrary external URLs. |
| Notifications and administrator audit trail | Existing `Notification` and `AuditLog` models. Skill review decisions record the reviewer, outcome, and owner notification. |
| Digital business card | Public vCard route includes only contact details explicitly made public by the profile owner. QR codes encode only the public portfolio URL. |
| Profile image | Owner uploads are signature-checked and stored under a random filename in the API's profile-image directory; the URL is persisted in `StudentProfile.brandKit`. Replacement removes the prior managed file. |

## Route map

### Public

- `GET /api/public/:slug?lang=en|te|hi` — approved public profile and localized public items.
- `GET /api/discovery?q=&college=&department=&graduationYear=&skill=&technology=&category=&sort=relevant|recent&page=1&limit=9` — paginated approved/public student profiles, public project/achievement/education/certification summaries, featured-by-public-content and recently published profiles, plus category options from platform configuration. Skill, technology, and category filters only match public items in visible sections. The response omits private contact fields.
- `GET /api/public/:slug/business-card.vcf` — privacy-filtered vCard.
- `GET /api/public/:slug/resume` — public resume download, subject to visibility and approval.
- `GET /api/media/profile/:filename` — serves a supported uploaded profile image by its unguessable generated filename.
- `POST /api/crm/contact/:slug` — rate-limited contact submission for a published portfolio.
- `POST /api/portfolio-tools/public/:slug/journey` — rate-limited, privacy-preserving journey event.

### Authenticated owner

- `GET|PATCH /api/profile` — owner profile, theme, translations, and brand settings.
- `POST /api/profile/image` — authenticated, rate-limited profile-image upload; accepts PNG, JPEG, or WebP up to 3 MB.
- `GET|POST /api/items/:type`, `PATCH|DELETE /api/items/:type/:id` — owner-scoped portfolio management.
- `GET /api/portfolio-tools/preview` — authenticated draft-aware preview that excludes private contact details and disables tracking.
- `GET /api/portfolio-tools/health` — content and URL-format checks; no remote URL fetching.
- `GET /api/portfolio-tools/journey` — owner-only aggregate journey statistics.
- `POST /api/portfolio-tools/uptime/check`, `GET /api/portfolio-tools/uptime/history` — manual API/database checks and history.
- `GET /api/crm/messages`, `PATCH /api/crm/messages/:id` — owner-scoped contact workflow.

### Permission-gated administration

- `GET /api/admin/skill-verifications` — pending evidence queue.
- `PATCH /api/admin/skill-verifications/:id` — verify or reject pending evidence; requires `portfolio:review`.
- Existing portfolio submission, admin-account, audit, user, and platform configuration routes remain in place.

## Access and publishing rules

1. Public reads require a published profile with approved status and public item visibility.
2. Skill evidence is private and pending on submission. Only an authorized reviewer can change its status.
3. A verified evidence badge can be made public by its owner, but portfolio approval is required before it appears publicly.
4. Editing evidence resets verification when its core evidence fields change.
5. CRM messages and notes are private to the portfolio owner; public contact submission ignores caller-supplied ownership.
6. Admin endpoints enforce permissions in Express middleware; hiding a frontend control is not treated as authorization.

## Deliberate safety limitations

- The code-execution feature is **not enabled**. No visitor-provided code is executed in the Node.js API process.
- Health monitoring validates stored content and URL syntax but does not probe arbitrary URLs, avoiding SSRF.
- Uptime checks are manual and limited to the Helpora API/database; no scheduler or external probe service is configured.
- The QR code encodes a public URL only; it does not embed private profile data.
- Translation fields accept English, Telugu, and Hindi content, but not every static label and all content have complete translations yet.
- Profile-image files use local filesystem storage. A production multi-instance deployment needs a shared persistent volume or object storage; uploads reject SVG and validate image signatures.

