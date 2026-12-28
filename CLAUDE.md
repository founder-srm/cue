# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What Cue is

Cue is the shared event registration engine for Founders Club SRM: managers open an event in Cue from Canon (part of FC-OS), and one backend handles its registration, shortlisting, payments and venues. Developers build only a themed landing page per event.

Cue is this project, not the CUE configuration language.

**Current stage: 1 (Rules) is complete. Stage 2 (First event) is next.** Stages and exit criteria: [Build plan](README.md#build-plan). Update this line when a stage is completed.

## What exists today

`README.md` is the approved proposal, not a description of working code. Check that a path exists before relying on it.

- `site/`: static site (`index.html`, `readme.html`, `logo.svg`), deployed to GitHub Pages by `.github/workflows/pages.yml` on pushes to `main`. There is no build step.
- `site/readme.html` fetches and renders `README.md` in the browser. The workflow copies the root `README.md` into `site/` at deploy time (never commit that copy), so README edits pushed to `main` are public.
- Bun workspace root (`package.json`, `tsconfig.json`, `bun.lock`) and two packages. Each exports `./src/index.ts` directly, with no build step.
- `packages/config` (`@cue/config`): Zod schemas for the event config and its form fields, `parseEventConfig`, `checkAnswers`, preset fields, and helpers for IST dates, RA numbers, phones and emails. It is the only package that imports Zod. Tests can import `sampleEvent` from `@cue/config/testing`.
- `packages/engine` (`@cue/engine`): the state machine (`transition`), team rules (`checkEntry`), `headcount`, `checkConfigChange` and `defaultYearOfStudy`.
- Both packages return problems as a `Result` instead of throwing them, and take the current time as an argument instead of reading the clock.
- `.github/workflows/ci.yml`: on pull requests and pushes to `main`, installs with Bun 1.5.0 and runs `bun check`, `bun lint` and `bun test --check`.
- Everything else under "Planned architecture" below is unbuilt.

## Commands

Use Bun only (1.5.0, as pinned in CI), never npm, pnpm or yarn.

- Install: `bun install` (CI uses `bun install --frozen-lockfile`)
- Typecheck: `bun check`
- Lint: `bun lint` (built into Bun, configured in `.oxlintrc.json`)
- Test (typechecks the tests first): `bun test --check`
- Single test file: `bun test packages/engine/src/transition.test.ts`

There are no dev or migration commands yet. Record each here after running it. The `bun cue ...` commands in the README are planned for stage 4.

## Planned architecture

Layout and stack: [Tech stack and repo](README.md#tech-stack-and-repo). System diagram: [Architecture](README.md#architecture).

Build order: config, then engine, then db, then platform.

Import rules for internal packages. `bun lint` enforces them through `.oxlintrc.json`, except for `sdk`, `cli` and `events/*`, which need rules when they are built:

- `config` imports no internal packages.
- `engine` imports only `config`.
- `db` may import `config` and `engine`, for types. `engine` never imports `db`.
- `platform` may import `config`, `engine`, `db` and `ui`.
- `sdk` and `ui` may import only `config`.
- `cli` may import `sdk` and `config`.
- `events/*` import only `sdk` and `ui`, never `db`.

## Rules

**Boundaries**
- One shared engine serves every event. Never generate a backend per event; differences belong in the [event config](README.md#the-event-config).
- Canon owns the facts, the repo owns the looks. Never hardcode dates, fees or team sizes in a landing page.
- `packages/engine` is pure TypeScript: no Next.js, Drizzle or network imports.
- Production runs on Node. Bun is for installs, type checks and tests only: no `Bun.*` APIs or `bun:` imports outside test files.

**Registration** ([lifecycle](README.md#registration-lifecycle))
- Registrations are never capped. `targetHeadcount` is for planning only and must never block a registration.
- Organizers shortlist, and only shortlisted people pay. Do not build a waitlist.
- Registration state changes only through the engine's state machine. Never write the state column directly.
- Shortlisting changes state only when organizers publish the results.
- A team is all SRM or all external, never mixed.

**Payments** ([flow](README.md#payments))
- Store money as integer paise.
- One payment per registration, at a flat fee. For teams, the payment link goes only to the leader. Do not build per-member pricing.
- Payment closes the day before the event unless organizers set an earlier deadline.
- A UTR is unique, enforced by the database.
- A payment is confirmed only after an organizer approves it. A submitted UTR or screenshot is not proof of payment.

**Privacy** ([requirements](README.md#privacy-and-security), [returning participants](README.md#returning-participants))
- An RA number lookup never reveals personal details before sign-in. The response is always "Sign in to continue", whether or not a profile exists.
- A leader must be signed in before looking up any teammate. The lookup returns only the masked name, or "not found", in which case the leader types the details.
- Rate limit lookups per account.
- Follow the deletion schedule in the README. Without consent, data goes 90 days after the event.
- Session cookies stay on the accounts subdomain and are never shared with event sites.
- Secrets stay on the server, never in a browser or landing page.

## Definition of done

`bun check`, `bun lint` and `bun test --check` pass, and every new engine rule has a test.

## Workflow

- Work on a branch and keep PRs small.
- `main` is protected: merging needs a pull request with a passing `check` job from CI.
- Do not build ahead of the current stage.
- Ask before adding a dependency or changing the database schema.
- If the README and the code disagree, or a decision is missing, ask. Known gaps: [Open questions](README.md#open-questions).
