# Cue

**One registration engine for every Founders Club event**

By **Om Pratap Dhaker**, Associate Lead Technical, Founders Club, SRMIST
22 December 2026 | Status: Approved

---

## TL;DR

- **The problem:** every event needs a registration site, and we rebuild nearly the same backend each time. Only a handful of choices really change: solo or team, free or paid, venues, and form questions.
- **The idea:** Cue is that backend, built once. Organizers describe an event in Canon and click Open in Cue, and registration is ready for it.
- **How people get in:** anyone can register, organizers shortlist, and only shortlisted people pay.
- **What developers do:** run one command, get a working landing page, and spend their time on the theme.
- **What participants get:** registration on the event's own website, and details that fill themselves in if they have joined one of our events before.
- **What it runs on:** TypeScript, Next.js, and Postgres, starting on free hosting tiers.

---

## Contents

1. [Why build this](#why-build-this)
2. [How it works](#how-it-works)
3. [What each person does](#what-each-person-does)
4. [Features](#features)
5. [Architecture](#architecture)
6. [The event config](#the-event-config)
7. [Registration lifecycle](#registration-lifecycle)
8. [Payments](#payments)
9. [Returning participants](#returning-participants)
10. [Data model](#data-model)
11. [Privacy and security](#privacy-and-security)
12. [Tech stack and repo](#tech-stack-and-repo)
13. [Build plan](#build-plan)
14. [Risks](#risks)
15. [Open questions](#open-questions)
16. [Get involved](#get-involved)

---

## Why build this

When we set up a registration site, the backend comes down to the same few questions:

1. Is it an individual or a team event? If teams, what are the minimum and maximum sizes?
2. Is it free or paid?
3. Which venues are we using?
4. What do we ask on the form? Name, RA number, FA details, and so on.

The answers change from event to event, but the code behind them barely does. Forms, validation, team rules, payment checks, and exports get built again each time.

If those answers become **settings**, one backend can serve every event. A fix or a new feature then reaches all of them at once.

## How it works

```mermaid
flowchart LR
    A["Organizer fills in<br/>the event in Canon"] --> B["Clicks Open in Cue"]
    B --> C["Engine stores the<br/>event's settings"]
    C --> D["Registration is ready<br/>in test mode"]
    D --> E["Developer designs<br/>the landing page"]
    E --> F["Registration opens at<br/>the time set in Canon"]
    F --> G["Organizers shortlist"]
    G --> H["Shortlisted people<br/>pay, if it is a paid event"]
```

In a performance, a cue is the signal to begin. **Canon writes the event, and Cue starts it.**

There are three parts:

| Part | What it does |
|---|---|
| **Canon** | Part of FC-OS, and the single source of truth for every event. It gets a new "Open in Cue" button, separate from its existing Publish, which only makes an event visible inside FC-OS. |
| **The engine** | One shared backend that handles registrations, shortlisting, teams, payments, and venues for all events. |
| **The `cue` CLI** | A small command line tool that creates a ready-to-design landing page for an event. |

**No backend code is generated for each event.** The engine reads an event's settings and behaves accordingly.

## What each person does

### Organizers

Fill in the event in Canon, then a manager clicks Open in Cue. The button works only once every required detail is filled in and the dates and all venues are confirmed. After that, organizers shortlist registrations, review payments, assign venues, and export lists from FC-OS. No code is involved.

### Developers

```bash
bun cue new <event-id>    # create the landing page
bun cue dev hackfest      # work on it locally
```

```mermaid
flowchart LR
    A["cue new"] --> B["Working page with<br/>real event details"]
    B --> C["cue dev"]
    C --> D["Design the theme"]
    D --> E["Open a PR"]
    E --> F["Organizer checks<br/>the preview"]
    F --> G["Merge and deploy"]
```

Developers never have to touch forms, payments, sign-in, or the database. While they work, registration stays in test mode, so dummy entries never mix with real ones.

**The rule: Canon owns the facts, the repo owns the looks.** Dates, fees, and team sizes always come from Canon and are never typed into a page.

### Participants

They open `hackfest.thefoundersclub.tech`, click Register, and stay on that site. The only step that leaves it is Google's own sign-in screen. If they are shortlisted, they get an email, and for a paid event that email links to the payment page.

## Features

**Core**

- Solo events, team events, or both in one event, with minimum and maximum team sizes
- Free and paid events
- Unlimited registrations, with no capacity limit on the form
- Shortlisting by organizers, with a running headcount against the event's target
- Preset form fields such as name, RA number, and FA details, plus custom questions
- SRM students and outside participants, each with their own form fields, and never mixed in one team
- Team registration, where the leader enters everyone's details
- UPI payments for shortlisted people, with a generated QR code and a review queue
- Venue allocation by organizers
- Result and confirmation emails, and CSV export

**Later**

- QR check-in at the venue
- RFID attendance using the portable device we are building
- Submissions and judging for multi-round events
- Certificates

## Architecture

```mermaid
flowchart TB
    subgraph org["fc-os.tech (organizers)"]
        canon["Canon"]
        dash["Registrations, shortlisting,<br/>and payments dashboard"]
    end

    subgraph pub["thefoundersclub.tech (participants)"]
        site1["hackfest.thefoundersclub.tech"]
        site2["nextevent.thefoundersclub.tech"]
        acc["accounts.thefoundersclub.tech<br/>(sign-in)"]
    end

    engine["The engine"]
    db[("Postgres")]

    canon -->|"open in Cue"| engine
    dash -->|"server to server"| engine
    site1 -->|"/register"| engine
    site2 -->|"/register"| engine
    acc --> engine
    engine --> db
```

### Why one shared engine

| | A backend per event | One shared engine |
|---|---|---|
| Fixing a bug | Repeat the fix in every event | Fix it once |
| Returning participants | Each event starts from zero | Details carry over |
| Organizer view | Spread across databases | One dashboard |
| Main downside | More work for every event | An outage affects every live event |

That downside is real, so the engine gets automated tests and its own deployment, separate from FC-OS.

### Staying on the event's domain

Each landing page quietly forwards `/register` to the engine. The visitor's address bar never changes:

```ts
// next.config.ts, written by the CLI
async rewrites() {
  return [
    { source: "/register/:path*", destination: `${ENGINE}/e/${eventId}/register/:path*` },
    { source: "/engine/:path*", destination: `${ENGINE}/engine/:path*` },
  ];
}
```

The registration page also picks up the event's colors and fonts, so both pages look like one site.

## The event config

Opening an event in Cue sends the engine a config like this one. The values are only an example:

```ts
defineEvent({
  schemaVersion: 1,
  eventId: "<canon event id>",
  slug: "hackfest",
  name: "HackFest",
  tagline: "Build something in a weekend",
  description: "...",
  rules: "...",
  faqs: [{ question: "...", answer: "..." }],
  contacts: [{ name: "...", email: "...", phone: "..." }], // SPOCs, shown publicly
  dates: { // whole days in IST, 12:00 AM to 11:59 PM
    registration: { start: "2027-02-01", end: "2027-02-10" },
    shortlisting: { start: "2027-02-11", end: "2027-02-14" },
    event: { start: "2027-02-20", end: "2027-02-21" },
  },
  participation: { type: "both", min: 2, max: 4 }, // "solo", "team" or "both"
  audience: ["srm", "external"], // one or both, but a team never mixes them
  pricing: { type: "paid", amount: 10000 }, // in paise, so Rs 100 per registration
  paymentDeadline: "2027-02-17", // optional, defaults to the day before the event
  targetHeadcount: 200, // for planning only, never blocks a registration
  venues: [{ id: "...", name: "[Building] [Room No]" }], // all confirmed or booked
  fields: [
    { key: "name", label: "Full name", type: "text", scope: "member" },
    { key: "ra", label: "RA number", type: "ra_number", scope: "member", audience: "srm" },
    { key: "email", label: "Email", type: "email", scope: "member" },
    { key: "college", label: "College", type: "text", scope: "member", audience: "external" },
    { key: "idea", label: "Project idea", type: "textarea", scope: "team", maxLength: 1000 },
  ],
});
```

The engine builds the form and its validation from this. A custom question is one more entry in `fields`:

- **Types:** `text`, `textarea`, `ra_number`, `email`, `phone`, `number`, `checkbox`, `single_choice`, and `multiple_choice`. The two choice types also need a list of `options`.
- **Required or optional:** every question must be answered unless it says `required: false`.
- **Length:** a `text` answer can have up to 200 characters and a `textarea` answer up to 2,000. `maxLength` changes the limit for one question.
- **Who is asked:** `scope` decides whether each member or the whole team answers, and `audience` limits a question to SRM or external participants. Solo entrants are asked only the member questions. A question that nobody would see is accepted but never asked.
- **Identity:** an event open to SRM must ask for the RA number, in a field called `ra`. An event open to external participants must ask for the email, in a field called `email`.

### If the event changes after opening in Cue

| Change | What happens |
|---|---|
| Date, venue name, or description | The landing page updates without a deploy |
| Fee | Applies to anyone shortlisted after the change |
| Target headcount or venues | Can change at any time, with no effect on registration. Venues must stay confirmed or booked |
| New form question | Added to the form; earlier entries keep the version they were submitted under |
| Team size, solo or team, free or paid, or who can join, once registration is open | Blocked unless an organizer explicitly overrides it |
| Removing or changing a form question, once registration is open | Blocked unless an organizer explicitly overrides it |
| Slug | Locked, because it is the website address |

## Registration lifecycle

**There is no cap on registrations.** Anyone can register until registration closes, whether the event is free or paid. Organizers then shortlist based on the headcount they have in mind, and only shortlisted people are asked to pay.

Every registration is always in exactly one state, and only these moves are allowed:

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Registered: form submitted
    Registered --> Confirmed: shortlisted, free event
    Registered --> PendingPayment: shortlisted, paid event
    Registered --> NotSelected: not shortlisted
    PendingPayment --> PaymentSubmitted: proof sent
    PendingPayment --> Expired: payment deadline passes
    PaymentSubmitted --> Confirmed: approved
    PaymentSubmitted --> PaymentRejected: payment not found
    PaymentRejected --> PendingPayment: try again
    PaymentRejected --> Expired: payment deadline passes
    Confirmed --> CheckedIn: at the venue
    Confirmed --> Cancelled: drops out
    NotSelected --> [*]
    Expired --> [*]
    Cancelled --> [*]
    CheckedIn --> [*]
```

Check-in works only on the days of the event.

### How shortlisting works

Shortlisting has its own dates in Canon. It starts as soon as registration closes and ends before the event.

1. Organizers set a **target headcount** in Canon, for example 1,000. It guides planning and venue booking, and the engine never enforces it.
2. The event's organizing team and its managers choose registrations from the dashboard, which shows the running headcount against the target. Teams are shortlisted as a whole, and the headcount counts people, not teams.
3. A manager publishes the results. Only managers can do this. Registrations change state and emails go out only at this point, so the list can be changed freely until then.
4. If some shortlisted people do not pay in time or drop out, organizers can shortlist more from the registrations that have not been turned down yet. This is possible even after the shortlisting dates: through the payment deadline for a paid event, and until the day before the event for a free one.

What the shortlist is based on varies by event, and each event explains it in its rules or FAQs.

## Payments

Only shortlisted participants of a paid event reach this step. There is one payment per registration: in a solo event each person pays for themselves, and in a team event the payment link goes only to the leader, who makes one payment for the whole team. The fee is a flat amount per registration, never per member, so a solo entrant in a mixed event pays the same as a team.

Payment opens when results are published and closes at 11:59 PM the day before the event. Organizers can set an earlier deadline, which leaves time to replace people who do not pay. There is no minimum time to pay, so someone shortlisted on the last day has until 11:59 PM that night.

Proof sent in time can still be reviewed after the deadline. Nobody can try again after it, so a registration whose payment is rejected then expires.

Participants scan a UPI QR code generated for their registration, with the amount and a reference code already filled in:

```text
upi://pay?pa=<club-upi-id>&pn=Founders%20Club&am=100.00&cu=INR&tn=<registration-code>
```

```mermaid
sequenceDiagram
    actor P as Participant
    participant E as Engine
    actor O as Organizer
    O->>E: Publishes the shortlist
    E-->>P: Emails a payment link and deadline
    P->>E: Opens the link
    E-->>P: Shows a UPI QR code
    P->>P: Pays in any UPI app
    P->>E: Enters the UTR and uploads a screenshot
    E->>E: Checks the UTR has not been used before
    E->>O: Adds it to the review queue
    O->>O: Matches it with the account history
    O->>E: Approves
    E-->>P: Sends a confirmation email
```

**A plain UPI QR code cannot tell us that someone has paid.** We therefore ask for the UTR, which is the transaction's reference number. Screenshots are easy to fake, so organizers check the UTR against the account that received the money.

A later upgrade is to upload the bank statement and match payments automatically, so organizers review only the ones that do not match.

## Returning participants

Someone who has joined one of our events should not have to type everything again. Signing in **proves** who they are, and only then does the RA number **unlock** their profile:

```mermaid
sequenceDiagram
    actor P as Participant
    participant E as Engine
    participant G as Google
    P->>E: Enters RA number
    E-->>P: Sign in to continue
    Note over P,E: Same response whether or not a profile exists
    P->>G: Signs in with SRM account
    G-->>E: Confirms who they are
    E-->>P: Form filled in
    opt Team event, participant is the leader
        P->>E: Enters a teammate's RA number
        alt Profile found
            E-->>P: Masked name only, such as A*** K****
        else No profile
            E-->>P: Not found
            P->>E: Types the teammate's details
        end
    end
    P->>E: Checks the details and submits
```

RA numbers are easy to guess, so typing one before signing in always gives the same response, "Sign in to continue", whether or not a profile exists.

- **Teams:** a leader must be signed in before looking up a teammate. Entering a teammate's RA number then shows only a masked name, such as `A*** K****`, or "not found", in which case the leader types the details. The teammate gets an email and can report a mistake.
- **Lookup limits:** lookups are rate limited per account, so nobody can work through a list of RA numbers.
- **Outside participants:** they use a verified email in place of an RA number.
- **Details that go out of date,** such as year, section, and FA, are confirmed each time.

## Data model

```mermaid
erDiagram
    EVENTS ||--|{ EVENT_VERSIONS : "has"
    EVENTS ||--o{ VENUES : "uses"
    EVENTS ||--o{ REGISTRATIONS : "receives"
    EVENT_VERSIONS ||--o{ REGISTRATIONS : "submitted under"
    REGISTRATIONS ||--|{ MEMBERS : "includes"
    PEOPLE |o--o{ MEMBERS : "takes part as"
    REGISTRATIONS ||--o{ PAYMENTS : "paid by"
    VENUES |o--o{ REGISTRATIONS : "hosts"
    MEMBERS ||--o{ CHECKINS : "attends"

    EVENTS {
        uuid id
        string slug
    }
    EVENT_VERSIONS {
        int version
        json config
    }
    REGISTRATIONS {
        uuid id
        string state
        json answers
        datetime shortlisted_at
    }
    MEMBERS {
        string identity_key
        json details
    }
    PEOPLE {
        uuid id
        string ra_number
        string email
    }
    PAYMENTS {
        string utr
        int amount
        string status
    }
```

- A solo registration is simply a registration with one member.
- `PEOPLE` is shared across events, which is what makes autofill possible.
- `MEMBERS` keeps a copy of the details as they were submitted, so old records never change.
- The database itself blocks the same person from registering twice for one event, and the same UTR from being used twice.

## Privacy and security

We will be holding students' personal details, so these are requirements from the first version:

- **Ask first.** Details are saved for future events only if the person agrees, and they can ask for deletion.
- **Limit access.** Organizers see only what their role needs, and important actions are logged.
- **Verify before reuse.** Details typed in by a team leader become a reusable profile only after that person confirms them.
- **Separate sessions.** Sign-in lives on its own subdomain, and its cookie is never shared with event sites.
- **Keep secrets on servers.** Publishing keys never reach a browser or a landing page.
- **Delete on schedule.** How long we keep someone's details depends on whether they agreed to save them:

  | Who | Deleted |
  |---|---|
  | SRM students who agreed | 1 January, four years after enrollment. The year is the first two digits of the RA number, so `RA25...` is deleted on 1 January 2029 |
  | Outside participants who agreed | Four years after their last event |
  | Anyone who did not agree | 90 days after the event |

  An SRM student who registers after their deletion date is treated as not having agreed, so that registration is kept for 90 days after the event.

## Tech stack and repo

| Layer | Choice |
|---|---|
| Language | TypeScript |
| Apps | Next.js on Vercel |
| Database | Neon Postgres with Drizzle ORM |
| Validation | Zod |
| Interface | shadcn/ui |
| Monorepo | Bun workspaces, with Turborepo from stage 2 |
| Tooling | Bun for installs, type checks, and tests. Production runs on Node |

FC-OS already uses Neon and Drizzle, so part of this stack is familiar to the club.

```text
cue/
  apps/
    platform/     the engine: API, registration pages, sign-in
  events/
    hackfest/     one small landing page app per event
  packages/
    config/       event settings schema and preset fields
    engine/       rules: states, pricing, teams
    db/           tables, migrations, queries
    ui/           shared components and form renderer
    sdk/          what landing pages use to read event data
    cli/          the cue command
```

Packages are named after the project, such as `@cue/engine` and `@cue/sdk`. The rules in `@cue/engine` do not depend on Next.js or the database, so they can be tested on their own.

Packages import each other only in these directions:

- `config` imports no internal packages.
- `engine` imports only `config`.
- `db` may import `config` and `engine`.
- `platform` may import `config`, `engine`, `db`, and `ui`.
- `sdk` and `ui` import only `config`.
- `cli` may import `sdk` and `config`.
- `events/*` import only `sdk` and `ui`.

Bun runs installs, type checks, and tests, but production runs on Node, so code outside tests uses no Bun-only APIs.

## Build plan

Each stage ends with something we can use or show.

| Stage | What we build | Done when |
|---|---|---|
| **0. Skeleton** | Repo, Bun workspaces, CI | CI type checks and tests every pull request |
| **1. Rules** | Event config and registration states | Tests cover solo, team, free, and paid events |
| **2. First event** | Turborepo, database, deployment, free solo registration, sign-in, basic shortlisting with result emails, CSV export | The app deploys on every merge, and someone registers from their phone and gets a shortlist email |
| **3. Canon** | Open in Cue button, validation errors, test mode | A non-technical manager opens an event in Cue alone |
| **4. Landing pages** | The `cue` CLI, template, and theming | One command gives a working event page |
| **5. Teams** | Team registration, outside participants, autofill | A returning participant skips the retyping |
| **6. Payments** | Payment links and deadlines, UPI QR code, UTR checks, review queue | A shortlisted person goes from payment link to confirmed |
| **7. Venues** | Allocation, venue emails, QR tickets | Everyone is told the right venue by email |
| **8. Attendance** | QR check-in, then RFID devices | Both record attendance in the same place |

```mermaid
flowchart LR
    S0["0. Skeleton"] --> S1["1. Rules"]
    S1 --> S2["2. First event"]
    S2 --> S3["3. Canon"]
    S3 --> S4["4. Landing pages"]
    S2 --> S5["5. Teams"]
    S5 --> S6["6. Payments"]
    S6 --> S7["7. Venues"]
    S7 --> S8["8. Attendance"]
```

After stage 2, two groups can work side by side: one on Canon and landing pages, the other on teams and payments.

I suggest trying stage 2 on a small free session before we rely on it for a big event.

## Risks

| Risk | How we handle it |
|---|---|
| It never ships because it keeps growing | Small stages, each usable by itself |
| The people who built it graduate | Club-owned accounts, written docs, and at least two maintainers |
| An outage hits every event at once | Automated tests, a separate deployment, and CSV backups during live events |
| Free hosting limits or terms do not fit | Watch usage, and confirm the terms before any paid event |
| Shortlisted people do not pay, leaving empty places | Payment deadlines, reminders, and shortlisting more people |
| Payment review takes too long | UTR checks first, then automatic statement matching |

## Open questions
1. **Payments:** which UPI account receives the money, and who can check its history?

## Get involved
If you want to help, or you think part of this plan is wrong, please tell me.

**Om Pratap Dhaker**
[GitHub](https://github.com/opdhaker) | [LinkedIn](https://linkedin.com/in/opdhaker)
