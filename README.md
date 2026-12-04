# LEAFS OS — Company Command Center

Internal operating system of LEAFS. Next.js (App Router, TypeScript strict) on Supabase (Postgres + Auth, Frankfurt) and Vercel.
Design direction B "Studio". Architecture, roadmap and decision log: see the architecture document (Claude Docs) and `docs/`.

## Status: Phase 1 (core application)

| Area | State |
| --- | --- |
| App shell: icon rail (expandable), top bar, ⌘K command palette, light/dark, mobile bar | Built |
| Sign-in: Google (hd = leafs-underwear.com) and magic link for invited people | Built, needs Supabase + Google OAuth configured |
| Invitations, roles per department, activate/deactivate, audit log | Built |
| Personal dashboard: today, overdue, this week, inbox, activity | Built on real data |
| My tasks: personal tasks, due dates, priority, done | Built (projects and views come in phase 2) |
| Calendar, Command Center figures, all department modules | Honest "Coming in phase X" pages, no mock screens |

## Security model

- Every table has Row Level Security. Access is decided in SQL (`app.has_permission`, `app.can_read_task`, …), not in the interface.
- Roles are bundles of permissions; a role given with a department applies only there. `*` = Super Admin.
- Freelancers see only tasks assigned to them and the people they work with.
- Deactivation removes access at once (every policy checks `app.is_active_user()`) and blocks new sign-ins.
- The last active Super Admin cannot be removed or deactivated. Granting Super Admin requires being one.
- Changes to accounts, roles and invitations are written to an append-only audit log.
- `SUPABASE_SECRET_KEY` is server-only and used only to send invitation emails and to block deactivated accounts.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in the Supabase keys
npm run dev
```

Without a backend: `npm run preview` shows the interface with labelled demonstration data. Preview mode is ignored in production builds.

## Database

Migrations live in `supabase/migrations` and are the only way the schema changes.

```bash
npx supabase link --project-ref <ref>
npx supabase db push
```

## Tests

```bash
npm run lint && npm run typecheck
TEST_DATABASE_ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres npm test
```

`tests/db/rls.test.ts` builds a fresh database from the real migrations and checks, per role, what can and cannot be read or changed (22 cases). CI runs the same on every push.

## Brand

Colours from the Brand Book 2026: Leafs Green `#005c28`, Midnight `#1a1a1a`, white. Font: Manrope until the licensed Mont webfont is added (`--font-sans` in `src/app/globals.css`).
The logo is loaded from the webshop's theme assets; copy the approved files into `public/brand/` and set `NEXT_PUBLIC_LOGO_BLACK_URL` / `NEXT_PUBLIC_LOGO_WHITE_URL`.
