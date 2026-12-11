# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(An Electron desktop app and an Android app built with Capacitor from the same web code. The phone has its own interface, `phone.html`, not a squeezed desktop layout.)

## Users

One user: the owner. A university student who is also a teaching assistant, juggling college work, self-study, DSA practice (LeetCode) and life admin. A power user who knows every feature and uses Motion every day: planning and working on the laptop, checking and ticking things off on the phone. There is no onboarding audience; nobody else uses it.

## Product Purpose

Motion turns the owner's whole life into one scored game so things actually get done. Every task carries Productivity Points (PP); finishing early, on time or late, severity and category weight change what it earns; missing costs PP. Levels, titles and streaks accumulate on top.

Success means the owner stays locked in: the day's important work gets done, streaks hold, and nothing slips through because it lived in another app.

## Positioning

Not a neutral to-do list. Motion has stakes and arithmetic:
- **Pressure to lock in.** Streaks, levels and PP losses for misses make slacking feel costly. The stakes are the point, not decoration.
- **Honest trade-offs.** The PP a task is worth right now is visible before and while doing it, so the owner can see what matters most at a glance.
- **The hub of a personal app ecosystem.** Other apps feed it tasks: Recall (DSA revision), Valtr (password rotation) and Google Classroom (assignments). Motion is where everything that needs doing ends up.

## Operating Context

- **Laptop (Electron):** the main place to plan, add and work through tasks; the hub for the connected apps, which only run here.
- **Phone (Android):** deadline alerts, a morning summary and a streak reminder; quick checking and completing on the move.
- **Sync:** both devices keep a full copy and work offline; Firebase (the owner's own project) syncs them when online.
- **Connected apps (laptop only):** Recall makes a daily "Revise N DSA problems" task and picks surprise revisions on light days; Valtr makes "Change your <site> password" tasks; Google Classroom makes tasks for assignments from classes where the owner is a student (TA classes are excluded). These tasks complete themselves when the work is done in the source app.

## Capabilities and Constraints

Capabilities: quick add with chips (category, severity, due time, base PP, repeat, note) showing the most PP a task can earn; Today and All tasks as a list or board, grouped Overdue / Today / Tomorrow / This week / Later; daily and weekly repeats; undo for every action; History with search and filters; Stats (monthly PP, completion rate, a 26-week activity grid, PP per week, per-category breakdown); Categories with icon, colour and PP weight; light and dark themes; Settings for sync, phone alerts and connections.

Firm constraints:
- **Laptop and phone parity.** Everything works on both; the phone is a first-class app, not a companion.
- **Works offline.** Each device keeps a full copy; sync catches up later.
- **The game rules stay.** The PP formula, 300 PP per level, the titles from Casual Rookie to Life Prodigy, and auto-miss after 72 hours overdue.
- **Fast capture.** Adding and finishing a task must stay near-instant on both devices.

Not commitments (current behaviour that may change): the laptop keyboard shortcuts (N, /, 1–6, Ctrl+Z, Esc).

Terminology: PP (Productivity Points), severity (Low, Medium, High, Life changing), category weight, streak, best streak, level, title, missed, deferred, rescheduled.

## Brand Commitments

- Name: **Motion**, "The Ultimate Lock-In App".
- Title ladder: Casual Rookie, Disciplined Doer, Momentum Builder, Versatile Grinder, Relentless, Life Prodigy.

## Evidence on Hand

- Real usage data in `data.json` (about 100 completed, missed or deferred tasks; active categories Self Study, College, Leetcode, Lifestyle). It is personal: use it to judge real densities and task lengths, never copy it into public material.
- No testimonials, metrics or press exist; do not invent any.

## Product Principles

1. **Stakes are the feature.** Never soften PP, streak or miss consequences into decoration; make them felt.
2. **Show the trade-off.** What a task is worth, and what slipping costs, is visible where decisions are made.
3. **One place for everything to do.** Tasks from connected apps are first-class and say where they came from.
4. **Capture beats ceremony.** Adding or finishing a task never waits on a form, a sync or a dialog.
5. **Both devices, always.** A change that only works on one device is unfinished.
