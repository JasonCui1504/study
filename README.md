# MCAT Study · study.jascui.com

A personal MCAT study tool built with the same stack and look as the photography site
(`photography-site-next`): Next.js 16, Tailwind 4 and libSQL/Turso, with a single-user password login.

## Features

**Settings → Backup** downloads everything (schedule, cards and review history, sessions, practice, exams, mistakes,
notes, check-ins, settings and pictures) as one `.zip`. The browser fetches each table 500 rows at a time from
`/api/backup` and builds the file itself, so big collections don't hit the host's response-size limit; logins and push
keys are left out (`lib/backup.ts`, `lib/backup-file.ts`). **Restore a backup** shows what would change, downloads a copy
of the current data, then replaces it with the file's (older `.json` backups work too). Data is uploaded to
`restore_pages` first and swapped in as one transaction (`/api/restore`), so an interrupted restore changes nothing.

**Settings → Storage & limits** (`/settings/storage`, `lib/storage.ts`) shows the database's size against Turso's free
5 GB, what's using it, and the Vercel Hobby limits. To add the Turso account's rows read and written this month, create a
token with `turso auth api-tokens mint study-usage` and set it as `TURSO_API_TOKEN` in Vercel, with your account's slug
(`turso org list`) as `TURSO_ORG`, then redeploy.

**Settings → Start fresh** clears the areas you pick (plan, blocks, cards, sessions, practice, exams, mistakes,
books, outline ratings, check-ins, settings); your login and time zone stay. Type "clear" to confirm.

Every feature below can be switched on or off in **Settings → Features** (switching one off hides it from the menu,
dashboard and ⌘K palette and sends its pages to Settings; no data is deleted).

### Sprint tools

- **Today (`/today`).** Today's blocks from the Schedule, in time order, with their topics and notes; tick them off or
  start one. "Next up" is the first unfinished study block, with one button to start it (and its timer). Nothing is
  generated here: what you write on the Schedule is what shows. Each block's to-do list shows as tick boxes; ticking
  the last one marks the block done. To-dos are stored in the block's notes as "- …" / "- [x] …" lines
  (`lib/checklist.ts`). **Wrap up the day** (`/today/wrap`, linked from Today and ⌘K): time studied against the targets,
  what's done, unfinished blocks to tick off or move to tomorrow (as "any time"), the check-in and tomorrow's blocks.
- **Daily targets & scorecard.** Daily goals for study hours, cards reviewed, questions and CARS passages (Settings →
  Sprint), progress bars on the dashboard and Today, and a 14-day grid of the days you hit them.
- **Focus timer.** Focus/break cycles (25/5, 50/10, 90/15 or your own) inside the study timer, with a chime and a
  browser notification at each switch. Ending a session offers "count focus time only".
- **Quick capture (⌘K / Ctrl+K, or the + button).** Jump to any page, topic or reference sheet, start or end the
  timer, open a resource, or log a question set, CARS passage, mistake, flashcard or check-in without leaving the page.
- **Score projection.** A projected range from your full-lengths (recent and AAMC ones weigh more, half the trend is
  carried to test day) and "where the points are": topics ranked by weakness × how much room their section has left.
  On Exams and the dashboard (`lib/projection.ts`).
- **Mistake re-quiz (`/mistakes/quiz`).** Logged mistakes come back after 1, 3, 7, 14 and 30 days while you keep
  getting them right; a miss restarts the ladder (`lib/requiz-schedule.ts`).
- **Reference sheets (`/reference`).** Searchable physics, gen-chem and biochem/genetics equations, amino acids,
  hormones, psych/soc terms and lab techniques; any line becomes a flashcard in one click (`lib/reference.ts`).
  Formulas are written in LaTeX and typeset with KaTeX on the server (`lib/reference-tex.ts`). `/print/reference` is a
  white, two-column, letter-size version: pick sheets, hide notes, and "Save as PDF" opens the print dialog.
- **Topic notes (`/topics`).** Notes on each outline topic (saved as you type), its confidence, cards, mistakes, bank
  questions and accuracy on one page. Topic names in the Outline link there.
- **Resources hub.** Editable links (UWorld, AAMC, Khan Academy, Jack Westin…) on the dashboard and in ⌘K.
- **Phone notifications (Settings → Notifications).** Web push to the home-screen app (iPhone needs iOS 16.4+ and the
  app added via Share → Add to Home Screen) or any browser: a heads-up before each study block (WORK blocks are
  skipped), a morning summary (hours planned, cards and re-quizzes due, first block) and an evening wrap-up reminder
  if the check-in isn't done (it opens `/today/wrap`). Turn it on per device in Settings or the phone view's Decks sheet. The signing keys are made on
  first use and stored in the database (`lib/push.ts`, `public/sw.js`). Reminders are sent when
  `/api/notify?token=…` is opened, so point a free pinger (cron-job.org, every 5 minutes) at the link shown in
  Settings; Vercel Hobby's cron runs only once a day. Each reminder goes out once, however often it's pinged.
- **Daily check-in.** Sleep, energy, stress, a win and one fix for tomorrow (shown the next morning). A burnout warning
  appears after a few short-sleep / low-energy / high-stress days, and Stats shows 30 days of check-ins next to study
  hours and full-lengths.
- **Rest days & taper.** When rebuilding the plan: a weekly light day at half time, a final week that ramps down
  (80% → 40%), the last full-length at least a week out, and logistics tasks 14, 7 and 2 days before. A test-day
  checklist appears on the dashboard and Today in the last three weeks.

### Core

- **Dashboard.** Exam countdown and a **"I'm starting to study"** button that runs a live timer until you end it.
  The timer is stored on the server, so it survives reloads and works across devices. Ending a session asks what you
  studied (section, topic, notes), and you can lower the minutes if you took a break. The header has a compact
  start/stop control on every page. The dashboard also shows today, this week vs. plan and your streak, today's plan,
  cards due, your weakest topics, section progress, a study-time heatmap and weekly hours.
- **Flashcards** (Review and Decks under one tab). Spaced repetition with FSRS (`ts-fsrs`, the algorithm modern Anki uses). Basic and cloze
  (`{{c1::…}}`) cards, images by URL, sub/superscripts (`H_{2}O`, `x^{2}`) and keyboard review
  (space, 1–4, Z to undo). Modes: due, struggling and cram. CSV/TSV and Anki plain-text import, and **Anki package
  import** (`.apkg`/`.colpkg`, Decks → Import from Anki): the file is read in the browser (`fflate`, `fzstd` and
  sql.js served from `public/vendor`), both the old and the new collection formats; cards are rendered through
  their note-type templates, clozes stay clozes, Anki's decks become decks (choose the depth), and review progress,
  suspended cards and tags come along. Images are shrunk in the browser and stored
  in the database (`media` table, served from `/api/media/<hash>`, `lib/anki-media.ts`); audio isn't imported.
  Re-importing skips notes already here (`cards.ext_id`), but adds images to ones that lack them. Four starter decks
  (amino acids, physics/gen-chem equations, biochem, psych/soc) are seeded on first run.
- **Organising decks (`/decks`).** Sort by name, topic, uploaded file, most due, hardest and more; search and section
  filters. **Suspend** pauses a deck, or a whole topic or file at once (`decks.suspended`): its cards leave Review, the
  due counts and offline study, and keep their progress. Each deck shows the file its cards came from (`uploads`,
  `cards.upload_id`); importing an old file again fills in its name. A deck's topic is the one you pick, or worked out
  from its name or cards (`lib/deck-topic.ts`).
- **My cards (`/decks/mine`).** Your own cards on top of pre-made decks. **Missed question**: paste, drop or photograph a
  screenshot (or paste the text), write one fact and tap the words to hide; it lands in the mistake log and the
  "Mistakes" deck, with the screenshot under the answer. **Weak spot**: just the fact, into "Weak spots". Cards missed
  4+ times are listed (and flagged during review) with **In my words**: your version replaces the original, which is
  suspended. Own decks' new cards are studied before pre-made ones (`decks.own`, `lib/own-cards.ts`, `/api/capture`).
- **Offline decks (`/offline`).** Download decks to a phone or computer (here, or the Download button on a deck) and
  study them without internet; Remove deletes only that device's copy. Cards and unsent grades sit in IndexedDB, images
  and the page itself in the browser's cache, served by `public/sw.js` (`lib/offline.ts`). With no connection, any page
  leads to `/offline`. Grades are sent when the device is next online, at the time they were given (`/api/offline/sync`);
  if a card was reviewed later somewhere else, that later review keeps the schedule. The page itself opens without
  signing in, so anyone using the device can see decks downloaded to it.
- **Phone view (`/m`).** Flashcard review sized for a phone: tap the card to flip, grade buttons at the bottom within
  thumb reach, deck/section/mode in a bottom sheet, safe-area padding for the notch and home indicator. Open
  study.jascui.com/m on your phone and use Share → Add to Home Screen; it has its own manifest, so the icon opens
  straight into review. Signing in from there returns you to `/m`.
- **Practice.**
  - *Question log*: log sets done anywhere (UWorld, AAMC packs, books): source, section, topic, questions, correct,
    minutes. Shows 7-day volume and accuracy, accuracy by section and the lowest-scoring topics.
  - *Question bank*: bring in questions from online. Fetch a public page by URL, or paste what you copied (needed for
    sites behind a login). The importer finds numbered questions, lettered choices (also all on one line), answers
    (`Answer: B`, `*B.`, `✓`, or an answer key at the end), explanations and `Passage I` groups; CSV/TSV and JSON work
    too. You check and fix each question in an editor before saving. Passages, questions, choices and explanations take
    pictures: paste, drop or choose one (`app/components/PictureText.tsx`). Practise new, missed or shuffled questions;
    answers are recorded, and any miss can go to the mistake log in one click.
  - *CARS*: one entry per passage with time (min:sec) and score; average time vs. the 10-minute target, accuracy by
    discipline and over time.
  - *Weak areas*: every outline topic scored 1 (strong) – 5 (weak) from confidence, practice accuracy, recent mistakes
    and the section's last full-length scores (`lib/weakness.ts`). The planner uses this score. "Not touched yet"
    lists topics with nothing logged against them (no timer session, finished block, questions, mistake, reviewed
    card, Outline tick or notes; all CARS topics count once a passage is logged), with coverage per section and a
    "Schedule it" link that opens a new block for the topic (`/schedule?topic=…`, `lib/coverage.ts`).
- **Schedule.** "+ Add block" (or click the calendar): pick what it's for (C/P, CARS, B/B, P/S, or General with
  Flashcards, Full-length, Break, Work…), a time and a to-do list (Enter for the next item). Leave the title empty and
  it's named after its category ("CARS block"); type and topic are under More options (`lib/categories.ts`). Blocks
  show their to-do progress ("2/3") on the calendar. Month, week (hourly, drag to move or resize) and agenda views.
  **Auto-plan** (optional, asks first): from your exam date and hours per weekday it generates a plan in three phases:
  content review over every AAMC outline topic (more time for low-confidence topics), practice sets, then weekly
  full-lengths with review days, with daily flashcards and CARS. Rebuilding redistributes its missed blocks and keeps
  finished work and anything you added or moved by hand.
  A **block palette** of best-practice blocks (content review per section, practice passages, question bank, AAMC
  section bank, CARS, flashcards, weak-topic and mistake review, full-length and its review, breaks, rest day) drags
  onto the week or month view, or tap a block and then tap the calendar. **WORK** blocks (and any custom block you
  file under Work) are not study time: the planner schedules around them and they don't count toward hours. Make
  your own blocks with **+ New block**. "Repeat this week" copies a week forward; "Clear week" empties it, and "Clear all"
  empties the whole schedule (or from today on), with an undo. Weeks run Sunday to Saturday.
  The time zone follows the device; after a change the Schedule offers to move upcoming blocks to the new clock (all, or
  WORK only) or keep their clock times, with an undo (`lib/zone.ts`).
  A **balance check** (`lib/balance.ts`) scores the week against the phase you're in (content / practice / final)
  and lists what's missing or over-weighted, each with a one-click fix, plus a strip of the coming weeks.
  Subscribable `.ics` feed for Google/Apple Calendar.
- **Books.** The 7 Princeton Review MCAT books, plus any you add, each broken into chapters and sections. Paste a
  table of contents (`Chapter 3: Enzymes`, `3.2 Kinetics`, indented lines) or add them one at a time. Mark each
  chapter or section *Haven't started*, *Still learning* or *Mastered*; mastered ones are crossed off. Sections roll
  up into their chapter, so mastering every section masters the chapter.
- **Outline.** The AAMC content outline (144 science topics plus CARS skills) with 1–5 confidence ratings and
  "content reviewed" ticks. These drive the planner.
- **Exams.** Full-length and section-bank scores (118–132 per section, 472–528 total) with trend charts, and how many
  mistakes are logged per exam. An **AAMC materials** checklist (editable) tracks which official exams, section banks
  and packs are used; logging an exam as an AAMC one ticks it off. The planner saves unused AAMC full-lengths for the
  last full-length slots and labels earlier ones third-party.
- **Mistakes.** Mistake log by reason, topic and exam; filtering by an exam shows its review and can mark it done.
  Any entry can become a flashcard in one click.
- **Stats.** Year heatmap, weekly hours by section, review counts and retention, and an editable session log with
  manual time entry.
- **Study report (`/print/report`, "Make a report" on Stats or ⌘K).** A summary of any date range (last 7/14/30 days,
  this or last week, all time, or picked dates): study time and days studied, plan followed, card reviews and recall,
  questions and CARS accuracy, a per-section table, exams and the current projection, mistakes by reason, the weakest
  topics and check-ins, each compared with the same number of days before. White and letter-sized for "Save as PDF",
  or "Copy as text" to paste into a message (`lib/report.ts`).

## Local development

```bash
npm install
echo "STUDY_SESSION_SECRET=$(openssl rand -hex 32)" > .env.local
node scripts/set-password.mjs jason      # local database: .data/study.db
npm run dev
```

## Deploying to study.jascui.com

1. **Database.** Create a Turso database (`turso db create mcat-study`), then get its URL
   (`turso db show mcat-study --url`) and a token (`turso db tokens create mcat-study`).
2. **Vercel project.** Import this repo as a new project. Set these environment variables:
   - `STUDY_DATABASE_URL`: the `libsql://…` URL
   - `STUDY_DATABASE_AUTH_TOKEN`: the token
   - `STUDY_SESSION_SECRET`: a long random string (`openssl rand -hex 32`). Changing it signs everyone out and
     breaks calendar subscriptions.
3. **Login.** Either:
   - **In the browser:** also set `STUDY_SETUP_CODE` in Vercel (any phrase only you know). Until an account exists,
     the sign-in page offers "Create your account"; enter the code and choose a username and password. Setup closes
     for good once the account exists, and stays off entirely if `STUDY_SETUP_CODE` isn't set.
   - **From a terminal:** put the two database variables in `.env.prod` (gitignored) and run
     `node scripts/set-password.mjs jason --env .env.prod`. This is also how to change the password later.
4. **Domain.** In the Vercel project, open Settings → Domains and add `study.jascui.com`. Then add the DNS record
   Vercel shows (usually a `CNAME` from `study` to `cname.vercel-dns.com`) at your DNS provider for jascui.com.

The tables and starter decks are created automatically on first request.
