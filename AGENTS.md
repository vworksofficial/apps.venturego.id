# apps.venturego.id

React + Next.js + Firebase + Tailwind CSS app (VSV — pembiayaan syariah
siswa VentureGo), deployed on Vercel.

This file is supplied as project instructions at the start of each task. Do not
reread it before opening source. Load `nextjs-docs` when the task involves
routing, pages, components, caching, images, or metadata.

For frontend work, keep a **Verify production delivery** todo pending until all
of these are done:

- Preview every requested route and fix every runtime or build error. Server
  Components cannot contain event handlers; use CSS interaction or a Client
  Component boundary.
- When a Client Component calls a Server Action inside `useTransition`, keep
  `revalidatePath` out of the action. Return a serializable result and call
  `router.refresh()` in the client after success.
- Run `npm run build` (`next build --webpack`) to completion, inspect its route
  table, and preview every requested route on the dev server. A clean source
  inspection is not a substitute for a passing build.

## Backend: Firebase (not Payload)

This project previously used Payload CMS; it now uses Firebase exclusively.
There is no `src/payload.config.ts`, no `src/collections/`, and no
`src/app/(payload)/`. Do not add Payload back unless the user explicitly asks.

Firebase services (see `FIREBASE_SETUP.md` and `LOCAL_BACKEND.md`):

- **Authentication** — Google sign-in in production live, plus demo
  email/password accounts (`src/lib/demo-accounts.json`) during local
  development. There is no anonymous sign-in. Staff access is gated by the
  built-in primary email `vworksofficial@gmail.com`, the demo admin
  `demo.admin@venturego.id`, and the `FIREBASE_ADMIN_EMAILS` server allowlist.
- **Cloud Firestore** — the `applications` collection (and any future app
  records). Rules deny all client access (`firestore.rules`); all reads and
  writes go through the Admin SDK in Server Actions or route handlers.
- **Google Drive** — applicant documents are uploaded through
  `api/applicant/uploads` (Firebase ID token verified, size/type and file
  signature checks) into the `VSV.VentureGo.id [database]` folder tree (OAuth as the Drive
  owner via `GDRIVE_REFRESH_TOKEN`; root folder auto-created). Staff access is
  proxied through authenticated server routes.

Local development connects directly to the Firebase project configured in
`.env.local` (no local Auth/Firestore emulator required).

## Payload Data Integrity (applies to Firebase mutations)

For user-facing mutations, validate and allowlist every submitted field on the
server and return structured errors the UI can display. Grant create only
through the narrow submit flow, and protect server-owned workflow fields
(`status`, `internalNotes`, `financialPlan`, `ownerFirebaseUid`, timestamps)
so clients cannot set them directly. Enforce ownership and other durable
invariants at the Server Action boundary, not only in UI checks.

Verify the Firebase ID token server-side with `firebase-admin`, and only for
users whose `sign_in_provider` is `google.com` or `password` (use
`isAllowedSignInProvider`). Staff actions must call `getStaffSession()` and
check `FIREBASE_ADMIN_EMAILS` / the built-in staff emails. Never log, print, or
expose tokens, service-account keys, or `.env.local` values.

Do not create placeholder Firestore collections just because Firebase is
present. Add collections only when the user needs durable application data.

## Development Server

A Next.js development server is **always running** on `$PORT` (default 3000).
You don't need to start it manually.

- Preview URL: The user can access the running app through the preview panel
- Hot reload: Changes to source files are reflected immediately

## Project Structure

This project uses Next.js App Router route groups:

- `src/app/(frontend)/` - Public application pages, dashboards, admin UI
- `src/app/api/` - Internal API routes (staff session cookie, document proxy,
  applicant uploads at `api/applicant/uploads`, Xendit webhook at
  `api/webhooks/xendit`)
- `src/lib/` - Shared utilities (`firebase-client.ts`, `firebase-admin.ts`,
  `firebase-session.ts`, `firebase-data.ts`, `financing-plan.ts`,
  `departure-financing.ts`, `documents.ts`, `gdrive.ts`, `upload-client.ts`,
  `xendit-callback.ts`)
- `firestore.rules`, `firebase.json` - Firebase security and emulator
  configuration

## Key Files

- `src/app/(frontend)/layout.tsx` - Root layout component
- `src/app/(frontend)/page.tsx` - Public financing application form
- `src/app/(frontend)/actions.ts` - Application submit/discard Server Actions
- `src/app/(frontend)/admin/` - Staff review panel (no login page; staff sign in from `/`)
- `src/app/(frontend)/dashboard/` - Applicant dashboard pages and Server Actions
- `src/app/(frontend)/not-found.tsx` - Custom not-found page
- `src/app/(frontend)/styles.css` - Global styles and Tailwind CSS import
- `src/lib/firebase-admin.ts` - Admin SDK init, `isStaffEmail` allowlist
- `src/lib/firebase-session.ts` - Staff session cookie helpers
- `next.config.ts` - Next.js configuration
- `package.json` - Dependencies and scripts
- `.mise.toml` - Toolchain versions (Node.js, pnpm)

## Styling

This project uses **Tailwind CSS v4** for frontend styling. Tailwind and its
PostCSS plugin are already installed and configured, and Tailwind is loaded by
the `@import "tailwindcss"` directive in `src/app/(frontend)/styles.css`.

Use Tailwind utility classes directly in JSX for application UI. Keep
`styles.css` for the Tailwind import, shared theme tokens, and truly global base
styles; do not default to inline style objects, CSS-in-JS, or hand-written
component classes when Tailwind utilities express the same design.

## Data/Backend Decision

Use the lightest stack that satisfies the request:

- Static UI, local browser state, games, or offline tools: no backend.
- Server-side compute, secrets, OAuth, email, webhooks, or third-party API
  calls without durable local data: Next.js server components, server actions,
  or route handlers.
- Durable records, admin-managed content/data, uploads, users, bookings,
  inventory, saved preferences, or data that persists across devices/sessions:
  Firestore via Firebase Admin SDK in Server Actions/route handlers; Google
  Drive for files via the verified upload route.
- Explicit Supabase request: use the Supabase flow instead.

## Auth Modeling

Keep two authorization concerns distinct:

- Staff Firebase Auth controls who can manage applications in `/admin`
  (Google in production, plus `src/lib/demo-accounts.json` email/password in
  local development + built-in staff emails / `FIREBASE_ADMIN_EMAILS` allowlist
  - session cookie). There is no admin login page; staff sign in from `/`.
- Applicant sessions are Google Firebase Auth users (or local demo
  email/password users in development) tied to the upload and application flow;
  documents and records are scoped by `ownerFirebaseUid`.

In production live (`NODE_ENV === 'production'`), the welcome page shows only
the single `Masuk dengan Google` button. In local development, the welcome page
also shows `Masuk User` / `Masuk Admin` buttons that sign in directly with
`src/lib/demo-accounts.json` (no sign-in page). Staff are routed to `/admin`
and everyone else to `/dashboard`. Never grant staff access to applicant
accounts, and never bypass the allowlist for `/admin`.

## Security Rules

- Keep `firestore.rules` deny-all. Client code must never write Firestore
  directly; applicant file bytes flow only through `api/applicant/uploads`
  into the shared Google Drive folder.
- Private document bytes are only served through authenticated server routes
  (see `src/app/api/admin/...`), never from a public URL.
- Server-only values live in `FIREBASE_*` and `GDRIVE_*` variables; web config
  lives in `NEXT_PUBLIC_FIREBASE_*` (public by design). Keep OAuth client
  secrets, refresh tokens, and service-account keys out of source, client
  bundles, and Payload-like document data.

## Schema Safety

Before changing existing Firestore record shapes, classify the change:

- Greenfield: additive fields and starter records may proceed.
- Existing/follow-up: optional fields and new record types can usually
  proceed with a concise preview.
- Pause for confirmation: deletes, renames, type changes, `required`
  constraints, bulk document updates, and content deletes.

Treat follow-up requests after data exists as existing-app edits. Do not run
destructive or ambiguous document mutations until the user confirms. Route
that confirmation through `ask_user_question` with the affected records,
data-loss risk, and preservation plan, and pass exactly
`options: ["Yes", "No"]` with `multiSelect: false`. End the turn after the
tool call and wait for the user's answer before proceeding.

Firestore is schema-less but record meaning is not: when changing a field's
shape, plan migration or compatibility for existing `applications` documents
before editing code. Make code/version history and Firestore document data are
separate. Rolling back code does not roll back document data.

## Routing

Frontend pages live in `src/app/(frontend)/`. Pages are defined by creating
`page.tsx` files:

- `src/app/(frontend)/page.tsx` - `/`
- `src/app/(frontend)/dashboard/page.tsx` - `/dashboard`
- `src/app/(frontend)/dashboard/angsuran/page.tsx` - `/dashboard/angsuran`

Staff panel is at `/admin`. Dashboard pages that need applicant data are Client
Components: sign in with Google via `firebase/auth`, obtain an ID token, and
call a `'use server'` action that verifies the token and queries Firestore with
the Admin SDK (see `dashboard/angsuran/actions.ts`,
`dashboard/actions.ts`). Do not query Firestore from the client directly.

## Environment Variables

Firebase variables are documented in `FIREBASE_SETUP.md`:

- Server-only: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`,
  `FIREBASE_PRIVATE_KEY`, `FIREBASE_ADMIN_EMAILS`
- Public web config: `NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_SITE_URL`
- Google Drive (server-only): `GDRIVE_OAUTH_CLIENT_ID`,
  `GDRIVE_OAUTH_CLIENT_SECRET`, `GDRIVE_REFRESH_TOKEN` (OAuth client for Drive
  access as the file owner; root `VSV.VentureGo.id [database]` folder auto-created)

Xendit callback configuration is documented in `XENDIT_SETUP.md`:

- Server-only: `XENDIT_CALLBACK_TOKEN` for verifying existing invoice callbacks
  and forwarding callbacks from the shared Xendit account. New invoice checkout
  is no longer offered by this app. Never expose the token or prefix it with
  `NEXT_PUBLIC_`.

Do not ask the user to paste secret values into chat, code, comments, or docs.
Do not print, log, summarize, or expose secret values. Treat saved environment
variable values as write-only. Add, replace, or delete user-provided
environment variables only when the user explicitly asks for secret or
integration setup. Do not put private values in rendered props, browser
components, or `NEXT_PUBLIC_*` variables.

## File Writing

When writing multiple files, parallelize independent Write calls in a single
response. Files are independent when none depends on another's output at write
time. Batch by dependency layer — don't write files one at a time.

## Project Docs To Read First

Read the matching doc before working in these areas:

- `docs/MIGRASI-BLUEPRINT.md` — moving `apps.venturego.id` from the previous VentureGo app
  (Prisma/Neon, `venture-go.vercel.app`) and importing its 36 legacy contracts. Never delete the
  old app, its database, or its Drive folders; never write to its database.
- `XENDIT_SETUP.md` §6 — the Xendit account is shared. `/api/webhooks/xendit` must keep
  forwarding `trm-` (Turrima) and `vsv-` (legacy app) callbacks; removing them silently loses
  payments.
- `docs/rebranding/00-MULAI-DI-SINI.md` — active rebranding plan, status, and resume steps.
- `docs/DESAIN.md` — design reference (colors, gradients, fonts, motion).
- `docs/usulan/` — accepted proposals (e.g. flexible payments and remaining-balance bugs).
- `docs/rencana-mobile/` — long-term mobile/cooperative plan (not implemented).

## Workflow Documentation (mandatory)

`DOKUMENTASI_ALUR_KERJA.md` is the single source of truth for applicant and
staff workflows (including Google Drive effects and UI/UX behavior). Every
application change — features, flows, pages, statuses, error messages, Drive
structure, payment integration — must update that file in the same commit,
including its "Tanggal terakhir diperbarui" header. Keep §8 (Known Caveats) in
sync: remove caveats when they are fixed.

## Important

- The dev server must listen on `$PORT` - do not hardcode a port
- Use `pnpm install` to add new dependencies
- Do not weaken `firestore.rules` to make a feature work;
  route access through authenticated server code instead
- Toolchain versions are managed by `.mise.toml`, not installed manually
- This template is Next.js App Router + React 19 + Firebase + Tailwind CSS v4;
  check `package.json` before adding or using other dependencies
- Format changed files with `pnpm format` (oxfmt) before finishing
- Keep `src/app/(payload)/` absent; do not reintroduce Payload routes

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
