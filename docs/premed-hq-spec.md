# Premed HQ — build spec

A personal web app for tracking the logistics of applying to medical school over the next 2–3 years: experiences and
hours, reflections and essay ideas, programs I'm applying to (starting with the Harvard Extension School premedical
program), letters of recommendation, and every deadline, all on one customizable dashboard.

> **How to use this file.** Create a new GitHub repo (suggested name: `premed`), add this file to it as `SPEC.md`,
> start a Claude Code session on it, and paste the **Kick-off prompt** below. Build in the phases at the end. Phase 1
> is meant to be usable within the first session or two.

---

## Kick-off prompt (paste into the new session)

```
Read SPEC.md in this repo. It's the full spec for "Premed HQ", a single-user Next.js app for tracking my
medical school application logistics. Build Phase 0 and Phase 1 exactly as described, then stop and show me.

Two of my existing repos are the reference for code and look. Clone them read-only for reference:
  - JasonCui1504/tasks : copy the desktop grid dashboard (app/Grid.tsx), the auth/login + account-setup flow
    (lib/auth.ts, app/login, app/api/auth), web push (lib/push.ts, public/sw.js, app/push-client.ts),
    the GitHub Actions reminder cron (.github/workflows/notify.yml + app/api/cron) and the per-account
    grid layout saving (settings.grid_layout).
  - JasonCui1504/study : copy the page look: Tailwind 4 with the color tokens in app/globals.css, the shared
    class names in app/ui.ts (inputCls, btnCls, panelCls, labelCls…), the Header/nav pattern, and the
    feature on/off toggles (lib/features.ts, Settings → Features).

Same stack as both: Next.js 16 (read node_modules/next/dist/docs before writing code; it has breaking changes),
React 19, TypeScript, Tailwind 4, libSQL/Turso, deployed on Vercel. Commit as you go.
```

---

## 1. Principles

1. **Tracking, not writing.** This app holds hours, facts, dates, contacts, short reflections and essay *ideas*.
   Essays get drafted somewhere else (Google Docs). No rich-text editor, no essay character counters, no AI writing.
   Text fields are plain textareas meant for a few sentences.
2. **Usable ASAP.** Phase 1 must let me log hours, jot reflections, track the Harvard Extension program and see
   upcoming deadlines on a dashboard. Everything else comes after.
3. **Calm pages.** Each tab is a normal, readable web page with one main list and one main action. The dashboard is
   the only dense page, and I control what's on it. Default to fewer things on screen. Hide empty sections.
4. **Customizable.** I choose dashboard boxes, their size and position, which tabs exist (feature toggles), the
   category lists, tags, hours goals and reminder timing.
5. **Built for 3 years of data.** Easy logging, good backfill, and a one-click full export. Nothing should be lost.
6. **Single user**, private. Contact details of letter writers and supervisors stay in my database only.

### Non-goals
- No essay drafting or word processing.
- No file uploads (store links to Google Drive docs instead).
- No multi-user or sharing.
- No scraping of MSAR or other paid data (school data, later, is entered by hand).

---

## 2. Stack and conventions

| Thing | Choice | Borrow from |
|---|---|---|
| Framework | Next.js 16 App Router, React 19, TypeScript | both repos |
| Styling | Tailwind 4 with the jascui.com palette tokens (`--canvas #0d1110`, `--surface #141c17`, `--lift #1c2820`, `--line #243028`, `--accent #4a7c59`, `--accent-dim #2d4a3e`, `--prose #deeade`, `--subtle #b0c8b8`, `--faint #8aa498`) and Geist fonts | `study/app/globals.css`, `study/app/ui.ts` |
| Dashboard grid | 24×16 snap grid, boxes moved by title bar, resized from corners/edges, swap-on-drop, push-aside, Undo, "+ Add box", "Reset layout", saved per account | `tasks/app/Grid.tsx` (port the logic; restyle with Tailwind) |
| Database | libSQL / Turso via `@libsql/client`; schema created/migrated on startup in `lib/db.ts` | both |
| Auth | username + password (scrypt), HMAC-signed 180-day session cookie, first-visit "Create your account" with a setup code | `tasks/lib/auth.ts` |
| Push | `web-push`, VAPID keys, service worker, "Send a test notification" | `tasks/lib/push.ts`, `public/sw.js` |
| Reminder cron | GitHub Actions every ~10 min calling `/api/cron` with `CRON_SECRET` | `tasks/.github/workflows/notify.yml` |
| Feature toggles | Settings → Features hides tabs and dashboard boxes; never deletes data | `study/lib/features.ts` |
| Hosting | Vercel, subdomain e.g. `premed.jascui.com` (pick any) | both |

Env vars (put them in `.env.example`): `PREMED_SESSION_SECRET`, `PREMED_DATABASE_URL`, `PREMED_DATABASE_AUTH_TOKEN`,
`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`.

Dates: store as `YYYY-MM-DD` strings for date-only things, ISO timestamps for moments; compute "today" in my saved
time zone (copy `lib/time.ts` helpers from tasks).

---

## 3. Navigation

Top nav (desktop) / bottom tab bar + "More" sheet (phone). Tabs marked *later* ship hidden behind feature toggles
until their phase.

| Tab | Route | Phase | Purpose |
|---|---|---|---|
| Dashboard | `/` | 1 | Customizable grid of boxes |
| Experiences | `/experiences` | 1 | Activities + hours log |
| Workshop | `/workshop` | 1 | Reflections, notes, essay ideas |
| Programs | `/programs` | 1 | Anything I apply to: Harvard Extension, summer/research programs, scholarships, jobs, later med schools |
| Timeline | `/timeline` | 1 | All dated items in one list + application-cycle plan |
| Letters | `/letters` | 2 | Letter writers and letter status |
| Schools | `/schools` | 4 *later* | School list + GPA calculator |
| Secondaries | `/secondaries` | 4 *later* | Prompt and submission tracking (not drafting) |
| Interviews | `/interviews` | 4 *later* | Interview logistics, question bank, practice log |
| Settings | `/settings` | 1 | Features, lists, goals, notifications, export, account |

Global: a **"+ Log"** button in the header on every page (and ⌘K / Ctrl+K) opening Quick capture (§5.1).

---

## 4. Data model

All tables have `id INTEGER PRIMARY KEY`, `created_at`, `updated_at`. Single user, but keep an `owner` column like
the tasks app so auth stays simple. Use soft archive (`archived_at`) instead of delete wherever data is history.

### 4.1 `experiences`
One row per activity, shaped like an AMCAS Work/Activities entry so it can be copied out later.

| Field | Type | Notes |
|---|---|---|
| title | text | "ED volunteer", "Shadowing Dr. Lee" |
| organization | text | |
| category | text | key from the editable category list (§4.9) |
| clinical | bool | counts toward clinical hours (defaults from category) |
| patient_contact | text | `direct` / `indirect` / `none` — direct patient contact matters for clinical hours |
| shadowing_specialty | text | shadowing only, e.g. "Emergency medicine" |
| shadowing_degree | text | shadowing only: `MD` / `DO` / `other` |
| city, state, country | text | AMCAS asks |
| start_date, end_date | date | end null = ongoing |
| status | text | `planned` / `active` / `paused` / `ended` |
| typical_hours_per_week | real | used for backfill and "anticipated hours" |
| anticipated_end_date | date | for projecting hours to submission day |
| contact_name, contact_title, contact_email, contact_phone | text | AMCAS asks for a contact per experience; record it *now* |
| summary | text | 2–5 sentences: what I do (facts, not the essay) |
| meaningful_candidate | bool | possible "most meaningful" entry |
| color | text | small dot on lists and charts |
| links | json | array of `{label, url}` (e.g. Drive doc with notes) |
| archived_at | timestamp | |

### 4.2 `hour_logs`
| Field | Type | Notes |
|---|---|---|
| experience_id | fk | |
| date | date | |
| hours | real | quarter-hour steps |
| note | text | optional one-liner ("triage, 3 pts, Spanish interpreting") |
| source | text | `log` (normal) / `backfill` (generated from a date range) |

Totals are always computed from logs, never stored.

### 4.3 `notes` (the Workshop)
| Field | Type | Notes |
|---|---|---|
| kind | text | `reflection` / `idea` (essay idea) / `note` / `question` (something to ask / think about) / `quote` (something someone said) |
| title | text | optional; list shows first line if empty |
| body | text | plain text, short |
| date | date | when it happened (defaults today) |
| experience_id | fk null | link to an experience |
| competencies | json | keys from §4.10 |
| themes | json | free tags ("why medicine", "failure", "teamwork", "underserved"…) |
| uses | json | where it could be used: `personal_statement`, `meaningful`, `secondary`, `interview`, `program_app` |
| strength | text | `raw` / `developing` / `strong` — how good a story it is |
| pinned | bool | |

### 4.4 `programs` (applications of any kind)
| Field | Type | Notes |
|---|---|---|
| name | text | "Harvard Extension School Premedical Program" |
| type | text | `postbac` / `summer` / `research` / `scholarship` / `job` / `volunteer` / `med_school` / `other` |
| organization | text | |
| url, portal_url | text | portal username is OK in notes; **never store passwords** |
| status | text | `researching` → `planning` → `in_progress` → `submitted` → `interview` → `accepted` / `waitlisted` / `rejected` / `withdrawn` / `enrolled` |
| priority | int | 1–3 |
| term | text | "Fall 2027" |
| fee | real | |
| decision_date | date | expected |
| notes | text | |

### 4.5 `checklist_items`
Requirements and steps for a program (or anything else).

| Field | Type | Notes |
|---|---|---|
| parent_type, parent_id | | `program` (later also `school`, `secondary`, `interview`) |
| label | text | "Transcript sent", "Statement of purpose (link)", "Pay fee" |
| due_date | date null | shows on Timeline/dashboard when set |
| done_at | timestamp null | |
| link | text | |
| sort | int | drag to reorder |

### 4.6 `deadlines` (free-standing dated items)
For dates not owned by a program/letter: "AMCAS opens", "Ask Dr. X by", "Register for MCAT", "CPR renewal".

| Field | Type | Notes |
|---|---|---|
| title | text | |
| date | date | |
| time | text null | |
| kind | text | `deadline` / `milestone` / `event` / `reminder` |
| category | text | free tag for filtering |
| done_at | timestamp null | |
| remind | json | offsets in days, e.g. `[14, 7, 1, 0]` |
| link | text | |
| plan_key | text null | set when created from the cycle plan (§5.4), so regenerating doesn't duplicate |
| notes | text | |

**The Timeline view is a union** of: `deadlines`, program checklist items with due dates, program decision dates,
letter due dates, letter check-ins due, and the countdown targets. Write one function
`timelineItems(from, to)` in `lib/timeline.ts` that returns them all in one shape:
`{ id, source, title, date, time?, done, href, urgency }`. Dashboard boxes, the Timeline tab and the cron all use it.

### 4.7 `letter_writers` (Phase 2)
| Field | Type | Notes |
|---|---|---|
| name, title, institution, email, phone | text | |
| kind | text | `science_faculty` / `nonscience_faculty` / `research_pi` / `physician` / `employer` / `volunteer_supervisor` / `committee` / `other` |
| relationship | text | how I know them, since when, which courses/projects |
| experience_ids | json | linked experiences |
| status | text | `idea` → `building` (relationship in progress) → `asked` → `agreed` → `materials_sent` → `submitted` → `thanked`; or `declined` |
| asked_on, due_on, submitted_on | date | |
| service | text | `amcas_letters` / `interfolio` / `committee` / `direct` / `other` |
| waived_access | bool | FERPA waiver |
| packet | json | checklist: CV sent, PS draft sent, talking points sent, deadline sent |
| check_in_days | int | how often to send an update (like Stay in touch in the tasks app); null = off |
| last_contact | date | computed from `letter_contacts` |
| notes | text | |

`letter_contacts`: `writer_id, date, kind (email/meeting/update/thanks), note`.
`letter_targets`: `writer_id, program_id` — which applications each letter goes to.

### 4.8 `settings` (one row)
`time_zone`, `grid_layout` (json, as in tasks), `phone_boxes` (json ordered list), `features` (json),
`cycle_year` (the AMCAS cycle I'm applying in, e.g. 2028), `submit_target` (date), `mcat_date` (date),
`countdowns` (json `[{label, date}]`), `hours_goals` (json, §4.11), `notify` (json: per-type on/off, quiet hours,
weekly summary day/time), `lock_layout` (bool).

### 4.9 Experience categories (editable list, seeded)
Seed with the AMCAS experience types (verify against the current AMCAS instructions when the cycle opens; the list
is editable in Settings): Artistic Endeavors · Community Service/Volunteer – Medical/Clinical · Community
Service/Volunteer – Not Medical/Clinical · Conferences Attended · Extracurricular Activities · Hobbies ·
Honors/Awards/Recognitions · Intercollegiate Athletics · Leadership – Not Listed Elsewhere · Military Service ·
Paid Employment – Medical/Clinical · Paid Employment – Not Medical/Clinical · Physician Shadowing/Clinical
Observation · Presentations/Posters · Publications · Research/Lab · Social Justice/Advocacy ·
Teaching/Tutoring/Teaching Assistant · Other.

Each category has: `key`, `label`, `short` (e.g. "Clinical (paid)"), `clinical` default, `color`, `group` for
dashboard totals: **Clinical**, **Shadowing**, **Volunteering (non-clinical)**, **Research**, **Leadership/Teaching**,
**Other**.

### 4.10 Competencies (editable list, seeded)
Seed with the AAMC premed competencies (verify the current list on the AAMC site; editable): Commitment to Learning
and Growth · Cultural Awareness · Cultural Humility · Empathy and Compassion · Ethical Responsibility to Self and
Others · Interpersonal Skills · Oral Communication · Reliability and Dependability · Resilience and Adaptability ·
Service Orientation · Teamwork and Collaboration · Critical Thinking · Quantitative Reasoning · Scientific Inquiry ·
Written Communication · Human Behavior · Living Systems.

### 4.11 Hours goals
`[{ group, target_hours, by_date }]` e.g. Clinical 400 by 2028-05-31, Shadowing 80, Non-clinical volunteering 150.
I set my own numbers. The app shows progress and the weekly pace needed to hit each goal.

### 4.12 Infrastructure tables
`push_subscriptions`, `notification_log` (dedupe key + sent_at, copy from tasks), `users`.

---

## 5. Pages

General page layout (all tabs except Dashboard): max-width ~1000px, a page title row with the one primary button
on the right, a slim filter row, then one list. Detail opens as its own page (`/experiences/[id]`) on desktop and as
a full-screen sheet on phone. Empty states say what to do next in one sentence with a button.

### 5.1 Quick capture (header "+ Log", ⌘K)
The most-used thing in the app; must take under 15 seconds on a phone.
- **Log hours**: experience picker (most recently logged first, active only), date (default today, chips "Today",
  "Yesterday"), hours (stepper and chips 1 / 2 / 3 / 4), optional one-line note. After saving: a small prompt
  "Anything stick with you today?" → one textarea that saves as a `reflection` note linked to the experience, or
  "Skip".
- **New note**: kind chips (Reflection / Idea / Note / Question / Quote), body, optional experience.
- **New deadline**: title, date, optional program.
- ⌘K also jumps to any page, experience, program or letter writer by name.

### 5.2 Experiences
- **List**: grouped by category group (Clinical, Shadowing, …), each group header shows total hours. Each row: color
  dot, title, organization, status, total hours, hours last 30 days, last logged date. Filters: status (default
  active + planned), category. Toggle "show ended".
- **Top strip**: totals per group with goal progress (only groups that have a goal or hours).
- **Detail page**: header (title, org, dates, status, contact), stats (total, this month, avg/week, projected at
  submission date = total + typical_hours_per_week × weeks until `submit_target` while active), the hour log
  (table, inline edit/delete), linked Workshop notes, linked letter writers, links.
- **Backfill** (important for experiences I already have): "Add past hours" → date range + hours per week (or a
  total) → previews generated weekly entries marked `source = backfill` → confirm.
- **AMCAS sheet** (`/experiences/amcas`): a read-only, print-friendly table of every experience with exactly the
  fields AMCAS asks for (type, title, org, dates, total hours, contact, city/state/country) plus a "missing" badge
  for any empty required field. This is the readiness check before applying.
- **Shadowing extras**: in the Shadowing group, a small breakdown by specialty and MD/DO.

### 5.3 Workshop
A notebook for reflections and essay ideas, not a writing tool.
- **Top**: a capture box ("Write down a moment, an idea, a question…") with kind chips. Enter-to-save on desktop
  (Shift+Enter for a newline).
- **Optional prompt line** above the box: a rotating reflection question (seed ~30, e.g. "A patient interaction
  you keep thinking about?", "When were you wrong this month?", "What surprised you about how care is delivered?").
  "Shuffle" link. Can be turned off.
- **List**: cards, newest first, pinned on top. Filters: kind, experience, competency, theme, use, strength, search.
- **Card**: kind badge, date, linked experience, first ~3 lines, tags. Click to expand/edit inline.
- **Coverage panel** (collapsible, right side on desktop): each competency with the number of notes tagged and how
  many are `strong`. Competencies with zero are shown faded, which is the "go get this experience" signal.
- **Idea board view** (toggle): notes of kind `idea` grouped by `uses` (Personal statement / Meaningful experiences /
  Secondaries / Interviews / Program applications), so when it's time to write I open one column and have my
  material.

### 5.4 Timeline
- **List view** (default): everything from `timelineItems()` grouped Overdue / This week / Next 30 days / Later /
  Done (collapsed). Each row: date, title, source badge (Program, Letter, Deadline, Plan), check-off. Filter by
  source/category; "Add deadline" button.
- **Month calendar view** (toggle): copy `CalendarView` from tasks.
- **Cycle plan** (`/timeline/plan`): enter `cycle_year` and `submit_target`. The app offers a template of milestones
  computed backward from the target, each with a checkbox; checked ones become `deadlines` with `plan_key`. Editing
  the target later offers to shift plan items. Template (relative and approximate; the exact AMCAS dates change
  each year, so confirm on the AAMC site and edit freely):
  - ~24–18 months before: pick letter writers to build relationships with; start shadowing log if not already
  - ~15–12 months before: MCAT registration opens / book MCAT date; HPA/pre-health committee intake if my school has one
  - ~9 months before: identify letter writers for sure; start personal statement brainstorming (from Workshop)
  - ~5–4 months before: ask for letters; request transcripts plan; finalize school list
  - ~1 month before (early May of the cycle year): AMCAS opens for entering data
  - target: submit primary (aim for the first weeks submission is allowed, late May/June)
  - +2–8 weeks: secondaries arrive; aim ≤ 2 weeks turnaround each
  - +3–10 months: interview season
  - Also: PREview/Casper scheduling if my schools require it; CV refresh every 6 months; letter-writer updates
- Program checklist due dates and letter due dates appear here automatically; they aren't copied.

### 5.5 Programs
- **List**: cards grouped by status (Researching, Planning, In progress, Submitted, Decision). Each card: name,
  type badge, next due item and its date, checklist progress (3/7), fee.
- **Detail**: header (name, type, status dropdown, links, term, fee), **checklist** (add, reorder, due dates, check
  off, link), deadlines, letters going to it (Phase 2), notes.
- **Templates** when creating: blank, "Post-bacc / premed program", "Summer research program", "Scholarship",
  "Job". A template only pre-fills generic checklist items (application form, transcript(s), statement/essay,
  resume/CV, recommendation(s), fee, interview); I edit them.
- **First real entry**: Harvard Extension School Premedical Program. I fill in its actual requirements and dates
  from its website. Don't hard-code any program's requirements in the app.

### 5.6 Letters (Phase 2)
- **List**: by status column (Idea/Building → Asked/Agreed → Materials sent → Submitted → Thanked), each card:
  name, kind, institution, due date, last contact, a dot when a check-in is due.
- **Coverage line** at top: count by kind (e.g. 2 science faculty, 1 non-science, 1 PI, 1 physician), so gaps show.
  Medical schools differ in what they require; this just shows what I have.
- **Detail**: contact info, relationship notes, linked experiences, packet checklist, which programs it goes to,
  contact log ("Logged an update email today" button), status history.
- **Check-ins**: if `check_in_days` is set, the writer shows up on the dashboard and gets a reminder when due
  (same logic as tasks' Stay in touch: due = last_contact + interval).

### 5.7 Settings
Sections: **Features** (tab/box toggles), **Dashboard** (lock layout, reset layout, phone box order), **Lists**
(experience categories, competencies, themes, deadline categories), **Goals** (hours goals, submit target, MCAT
date, countdowns), **Notifications**, **Data** (export JSON of everything; export experiences + hours CSV; import
JSON back), **Account** (password, time zone).

### 5.8 Later tabs (Phase 4, toggled off until then)
- **Schools**: hand-entered list (state, public/private, MD/DO, median GPA/MCAT I look up, mission notes, in-state
  friendliness, cost, why-this-school notes, tier: reach/target/likely), pipeline status per school
  (primary verified → secondary received → submitted → interview → decision), fees total. **GPA calculator**: enter
  courses (term, course, credits, grade, BCPM yes/no, retake), computes AMCAS-style overall and BCPM GPA, counting
  every attempt.
- **Secondaries**: per school: prompts (text pasted in), limits, status (not started / outlining / drafted /
  submitted), date received, date submitted, days open, link to the Google Doc, and links to Workshop ideas. A
  "reuse" view grouping similar prompts (diversity, adversity, why us, gap year…). No drafting here.
- **Interviews**: per interview: date, format (MMI / traditional / virtual), logistics checklist (travel, outfit,
  tech check, thank-you notes), question bank linked to Workshop stories, a practice log (date, prompt, how it
  went), and a simple MMI timer (2-min read, 6- or 8-min answer).

---

## 6. Dashboard

### 6.1 Desktop: grid workspace
Port `tasks/app/Grid.tsx`: 24×16 cells filling the window, drag title bar to move, drag corners/edges to resize,
swap on drop, push-aside, removed-box Undo, "+ Add box" in the first free spot, box title menu to change what a box
shows, "Reset layout". Save to `settings.grid_layout` (and localStorage as a fallback). Add one thing the tasks app
lacks: a **Lock layout** toggle so I can't move things by accident in daily use.

### 6.2 Box catalog
Each box is a small component with an empty state; boxes for switched-off features aren't offered.

| Box | Shows | Phase |
|---|---|---|
| Coming up | `timelineItems` for the next N days (box setting: 14/30/90), overdue on top in red, check off inline | 1 |
| Needs attention | overdue items, items due ≤ 3 days, letter check-ins due, active experiences not logged in 14+ days; "All good" when empty | 1 |
| Countdown | big number of days to a chosen date (submit target, MCAT, a program deadline, custom) | 1 |
| Hours | totals by group with goal bars and "needed per week" | 1 |
| Quick log | inline log-hours form (experience, hours, Log) | 1 |
| Recent notes | last 5 Workshop notes + "add" | 1 |
| Reflection prompt | today's rotating question + a textarea that saves a reflection | 1 |
| Programs | each active program: status, next item, progress | 1 |
| Weekly hours | bar chart of hours per week, last 12–26 weeks, stacked by group | 2 |
| Letters | writers by status, next due, check-ins due | 2 |
| Calendar | month grid of timeline items (port from tasks) | 2 |
| Competency coverage | competencies with note counts, faded gaps | 3 |
| Pinned notes | pinned Workshop notes | 3 |
| Experience | one chosen experience: hours this month, last logged, log button | 3 |

### 6.3 Default layout (keep it light)
Five boxes only: **Needs attention** (wide, top-left), **Countdown** (top-right), **Coming up** (tall, left),
**Hours** (middle), **Quick log** + **Recent notes** stacked (right). Everything else is added by me.

### 6.4 Phone
No grid. The dashboard is a vertical stack of the boxes chosen in Settings → Dashboard → Phone boxes (default:
Needs attention, Coming up, Quick log, Hours), reorderable with up/down buttons. Bottom tab bar: Home, Experiences,
+ (Quick capture), Workshop, More. Installable to Home Screen (manifest + icons, as in tasks).

---

## 7. Notifications

Web push via the tasks app's setup. `/api/cron` (called by GitHub Actions every ~10 min) builds the due
notifications from `timelineItems()` and the rules below, dedupes with `notification_log`, and respects quiet hours.

| Type | When | Example text | Default |
|---|---|---|---|
| Deadline | each item's `remind` offsets (default 7, 1, 0 days) at 9:00 | "HES application due in 7 days — 3 of 7 steps left" | on |
| Overdue | daily at 9:00 while overdue | "Overdue: Request transcript (2 days)" | on |
| Letter check-in | the day it's due, then weekly | "Time to send Dr. Lee an update — last contact Mar 2 (90 days)" | on |
| Logging nudge | active experience with no log in 14 days | "No hours logged for ED volunteer in 2 weeks — log any?" | on |
| Weekly summary | Sunday 7 pm (configurable) | "This week: 9.5 h (6 clinical). Next 14 days: 2 deadlines. Prompt: …" | on |

Settings → Notifications: turn on for this device, test, each type on/off, quiet hours, summary day/time.

---

## 8. Data safety
- **Export everything** (Settings → Data): one JSON file of all tables; **Import** restores into an empty database.
- **CSV export** of experiences and hour logs.
- Remind me monthly (notification, on by default) to download an export. Turso also keeps point-in-time backups.
- Never store passwords for portals. Contact details are mine only; nothing is sent to outside services.

---

## 9. Phases and acceptance criteria

### Phase 0 — scaffold (first session)
- Next 16 + Tailwind 4 project, palette/fonts/ui classes from `study`, Header with tabs, login + account setup from
  `tasks`, `lib/db.ts` that creates all Phase 1 tables, `.env.example`, README with the setup steps (Turso, Vercel,
  domain, account, cron secret, iPhone) mirroring the tasks README.
- **Done when**: deployed to Vercel on my subdomain, I can create my account and sign in on desktop and phone.

### Phase 1 — usable MVP (first session or two)
- Experiences (list, detail, create/edit/archive, hour logs, backfill), Quick capture (log hours + reflection
  prompt, new note, new deadline), Workshop (capture, list, filters, tags), Programs (list, detail, checklist,
  templates), Timeline (list view + deadlines CRUD), Settings (features, lists, goals, countdowns, export JSON),
  Dashboard grid with the 8 Phase-1 boxes and the default layout, phone stack.
- Seed: categories, competencies, reflection prompts. **No fake sample data.**
- **Done when**: I can add my real experiences, backfill past hours, log today's shift from my phone in under
  15 seconds, add the Harvard Extension program with its checklist and deadline, see that deadline on the dashboard
  in "Coming up" and "Countdown", and rearrange/save the dashboard.

### Phase 2 — letters, reminders, polish
- Letters tab (all of §5.6), push notifications (§7), Weekly hours box, Letters box, Calendar box + Timeline month
  view, CSV export, AMCAS sheet page, ⌘K jump-to.
- **Done when**: I get a real push on my phone for a deadline 7 days out and for a letter check-in.

### Phase 3 — depth
- Cycle plan generator (§5.4), Workshop idea board + coverage panel, Competency coverage / Pinned notes /
  Experience boxes, shadowing breakdown, projected hours at submission, lock layout, monthly export reminder.

### Phase 4 — application season (turn on ~6 months before applying)
- Schools + GPA calculator, Secondaries tracker, Interviews (§5.8).

---

## 10. Possible later integrations (optional)
- Read the MCAT test date from study.jascui.com for the Countdown box (a small authenticated JSON feed, the same
  pattern tasks uses for travel.jascui.com with a shared secret).
- Send Premed HQ deadlines to tasks.jascui.com so they show in the main to-do list (an `.ics` feed or a feed
  endpoint that tasks reads).

## 11. Decisions to confirm at the start of the build
1. Subdomain name (e.g. `premed.jascui.com`).
2. Target application cycle year and submit-by date.
3. My starting hours goals per group.
4. Whether the reflection prompt after logging hours is on by default (proposed: yes).
