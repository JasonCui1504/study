# MCAT Study · study.jascui.com

A personal MCAT study tool built with the same stack and look as the photography site
(`photography-site-next`): Next.js 16, Tailwind 4 and libSQL/Turso, with a single-user password login.

## Features

- **Dashboard.** Exam countdown and a **"I'm starting to study"** button that runs a live timer until you end it.
  The timer is stored on the server, so it survives reloads and works across devices. Ending a session asks what you
  studied (section, topic, notes), and you can lower the minutes if you took a break. The header has a compact
  start/stop control on every page. The dashboard also shows today, this week vs. plan and your streak, today's plan,
  cards due, your weakest topics, section progress, a study-time heatmap and weekly hours.
- **Flashcards** (Review and Decks under one tab). Spaced repetition with FSRS (`ts-fsrs`, the algorithm modern Anki uses). Basic and cloze
  (`{{c1::…}}`) cards, images by URL, sub/superscripts (`H_{2}O`, `x^{2}`) and keyboard review
  (space, 1–4, Z to undo). Modes: due, struggling and cram. CSV/TSV and Anki plain-text import. Four starter decks
  (amino acids, physics/gen-chem equations, biochem, psych/soc) are seeded on first run.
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
    too. You check and fix each question in an editor before saving. Practise new, missed or shuffled questions;
    answers are recorded, and any miss can go to the mistake log in one click.
  - *CARS*: one entry per passage with time (min:sec) and score; average time vs. the 10-minute target, accuracy by
    discipline and over time.
  - *Weak areas*: every outline topic scored 1 (strong) – 5 (weak) from confidence, practice accuracy, recent mistakes
    and the section's last full-length scores (`lib/weakness.ts`). The planner uses this score.
- **Schedule.** Set your exam date and hours per weekday and it generates a plan in three phases: content review over
  every AAMC outline topic (more time for low-confidence topics), practice sets, then weekly full-lengths with review
  days. Daily flashcards and CARS run throughout. Month, week (hourly, drag to move or resize) and agenda views.
  "Rebuild plan" redistributes missed tasks and keeps finished work and anything you moved by hand.
  Subscribable `.ics` feed for Google/Apple Calendar.
- **Books.** The 7 Princeton Review MCAT books, plus any you add, each broken into chapters and sections. Paste a
  table of contents (`Chapter 3: Enzymes`, `3.2 Kinetics`, indented lines) or add them one at a time. Mark each
  chapter or section *Haven't started*, *Still learning* or *Mastered*; mastered ones are crossed off. Sections roll
  up into their chapter, so mastering every section masters the chapter. Progress shows on the dashboard.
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
