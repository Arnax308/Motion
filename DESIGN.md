---
name: Motion
description: The Ultimate Lock-In App. A scored game over everything the owner has to do.
colors:
  ink-black: "#0B0B0F"
  panel-black: "#111116"
  card-black: "#16161D"
  raised-black: "#1C1C25"
  hover-black: "#1F1F29"
  hairline: "#23232D"
  hairline-strong: "#2F2F3B"
  text-primary: "#EDEDF2"
  text-secondary: "#A3A3B0"
  text-tertiary: "#6E6E7C"
  drive-violet: "#8B5CF6"
  drive-violet-bright: "#A78BFA"
  points-gold: "#F5B544"
  streak-ember: "#FB923C"
  done-green: "#34D399"
  miss-red: "#F87171"
  neutral-blue: "#60A5FA"
  paper: "#F7F7F9"
  paper-panel: "#F0F0F4"
  paper-card: "#FFFFFF"
  paper-hairline: "#E3E3EA"
  paper-text: "#17171C"
  paper-violet: "#7C3AED"
  paper-gold: "#B7791F"
typography:
  page-title:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.4px"
  phone-title:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "28px"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.6px"
  dialog-title:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    letterSpacing: "-0.2px"
  body:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  phone-body:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
  meta:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 500
  tag:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "10.5px"
    fontWeight: 600
    letterSpacing: "0.3px"
  number:
    fontFamily: "JetBrains Mono, ui-monospace, Consolas, monospace"
    fontSize: "13px"
    fontWeight: 700
  number-hero:
    fontFamily: "JetBrains Mono, ui-monospace, Consolas, monospace"
    fontSize: "22px"
    fontWeight: 700
rounded:
  radius-sm: "6px"
  radius: "8px"
  radius-lg: "10px"
  radius-xl: "12px"
  r-sm: "10px"
  r: "14px"
  r-lg: "20px"
  pill: "19px"
spacing:
  hair: "2px"
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "18px"
  gutter: "28px"
  phone-gutter: "16px"
components:
  button-primary:
    backgroundColor: "{colors.drive-violet}"
    textColor: "#FFFFFF"
    rounded: "{rounded.radius}"
    padding: "0 12px"
    height: "32px"
  button-primary-hover:
    backgroundColor: "{colors.drive-violet-bright}"
  button-secondary:
    backgroundColor: "{colors.card-black}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.radius}"
    padding: "0 12px"
    height: "32px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.radius}"
    padding: "0 12px"
    height: "32px"
  chip:
    backgroundColor: "{colors.raised-black}"
    textColor: "{colors.text-secondary}"
    typography: "{typography.meta}"
    rounded: "{rounded.radius-sm}"
    padding: "0 9px"
    height: "26px"
  tag:
    typography: "{typography.tag}"
    rounded: "4px"
    padding: "1px 6px"
  input:
    backgroundColor: "{colors.card-black}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.radius}"
    padding: "7px 10px"
  task-row:
    backgroundColor: "transparent"
    textColor: "{colors.text-primary}"
    padding: "10px 8px"
  task-card-phone:
    backgroundColor: "{colors.card-black}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.r-lg}"
  button-primary-phone:
    backgroundColor: "{colors.drive-violet}"
    textColor: "#FFFFFF"
    rounded: "16px"
    height: "52px"
---

# Design System: Motion

## Overview

**Creative North Star: "The Scoreboard After Dark"**

Motion is a scoreboard for one player, lit for late nights. The room is near-black and quiet; what glows is the score. Every surface is a dark, flat panel separated by hairlines, and colour is spent only where the game is: violet for drive and the next action, gold for points, ember for the streak, green for done, red for missed or late. The owner reads it at a glance, the way a player reads a HUD, so numbers sit in a monospace face and always line up.

It is an operating tool, not a poster. Density is high and calm: 14px body, 12px meta, rows that hover rather than shout. Ambition shows as precision: the PP a task is worth, how long until it auto-misses, and what slipping costs are always in the row, in the right colour, never decoration. The phone is the same world at thumb scale: larger type, rounder cards, bottom sheets and swipe actions, the same tokens.

Rejected: pastel productivity-app softness, gradients as decoration, glassy cards everywhere, confetti energy on routine actions, and any colour that doesn't mean something in the game.

**Key Characteristics:**
- Dark-first, with a complete light theme driven by the same token names.
- Flat tonal layers (bg, panel, card, raised) divided by 1px hairlines; shadows only on things that float.
- Colour is semantic and scarce: every hue maps to a game concept.
- Numbers (PP, times, counts, levels) are set in JetBrains Mono.
- Tabler outline icons at 17px (laptop) and 20px (phone).

## Colors

A near-black stage with one drive colour and a small set of game signals; the light theme mirrors every role.

### Primary
- **Drive Violet** (#8B5CF6; light #7C3AED): primary buttons, focus rings, the level ring and XP bar, the active nav icon, selected chips. The colour of acting.
- **Drive Violet Bright** (#A78BFA; light #6D28D9): hover on primary, links and "Undo", HIGH severity text.

### Secondary (game signals)
- **Points Gold** (#F5B544; light #B7791F): PP values, the quick-add estimate, MED severity, rescheduled tags, "soon" due times.
- **Streak Ember** (#FB923C; light #EA580C): the streak count and flame only.
- **Done Green** (#34D399; light #059669): completion, LOW severity, positive PP in history.
- **Miss Red** (#F87171; light #DC2626): overdue, missed, negative PP, LIFE severity, destructive actions.
- **Neutral Blue** (#60A5FA; light #2563EB): deferred (no PP change) and repeat tags.
Each signal has a `-soft` tint (12–14% alpha) used as the background behind that signal's text.

### Neutral
- **Ink Black** (#0B0B0F; light Paper #F7F7F9): page background.
- **Panel Black** (#111116; light #F0F0F4): sidebar, right rail, board columns, phone nav and sheet footers.
- **Card Black** (#16161D; light white): cards, inputs, popovers, dialogs.
- **Raised Black** (#1C1C25; light #F3F3F7): chips, selected segments, tool strips, toasts.
- **Hover Black** (#1F1F29; light #EBEBF0): hover and pressed backgrounds.
- **Hairline** (#23232D) and **Hairline Strong** (#2F2F3B): dividers, borders, inactive tracks.
- **Text** primary #EDEDF2, secondary #A3A3B0, tertiary #6E6E7C.

### Named Rules
**The Every-Hue-Means-Something Rule.** A colour is only used for its game meaning: gold is points, red is loss or lateness, green is done, blue is neutral or deferred, violet is action. Anything without a game meaning (labels, provenance, metadata) is neutral grey.

**The Soft-Behind-Signal Rule.** A coloured label sits on its own `-soft` tint, never on another hue and never as solid fill, except the check circle when done.

## Typography

**Body Font:** Inter (system-ui fallback), weights 400–800; the phone uses 800 for titles.
**Number Font:** JetBrains Mono (ui-monospace, Consolas fallback), weights 500–800, for every figure that is compared or scanned.

### Hierarchy
- **Page title** (700, 22px, −0.4px): one per laptop page ("Today", "All tasks").
- **Phone title** (800, 28px, −0.6px, 1.15): screen headers on the phone; sheet titles are 800 at 19px.
- **Dialog title** (700, 16px, −0.2px).
- **Body** (400, 14px/1.5 laptop; 15px/1.45 phone): task titles at 500 (laptop) and 650 at 15.5px (phone).
- **Meta** (500, 12px; phone 12.5px): category, notes, hints, group headers.
- **Tag** (600, 10.5px, +0.3px, uppercase text): DAILY, WEEKLY, RESCHEDULED, MOVED and source badges.
- **Numbers** (mono 700 13px in rows, 22px in KPIs, 800 15px PP on phone cards).

### Named Rules
**The Mono-for-Money Rule.** PP, due times, counts, levels and durations are always mono, so columns of numbers align and read as a score.

## Layout

Laptop: a three-column grid, sidebar 232px, flexible main, right rail 300px; the rail drops below 1200px wide. Pages pad 28px horizontally; page heads are sticky. Task rows are a flex line: check, title and meta, a hover-only tool strip, severity, due (84px min) and PP (64px min), right-aligned. Board mode lays groups out as columns of cards (min 200px).

Phone: one column with a 16px gutter, a 64px bottom nav with a raised violet add button, full-screen pushed screens that slide in from the right, and bottom sheets for detail and editing. Touch targets are at least 44px.

Spacing rhythm: 2, 6, 8, 10, 12, 14, 18, 22, 28px. Groups separate with a 12px header and a hairline; cards gap 8–12px.

## Elevation & Depth

Flat by default: depth comes from tonal layers (bg → panel → card → raised) and 1px hairlines, not shadows. Only floating layers cast a shadow.

**Shadow Vocabulary:**
- `--shadow-pop` (dark: `0 12px 32px rgba(0,0,0,.45), 0 2px 6px rgba(0,0,0,.3)`; light: `0 12px 32px rgba(20,20,40,.14), 0 2px 6px rgba(20,20,40,.08)`): popovers, menus, dialogs, toasts.
- Focus glow `0 0 0 3px var(--accent-soft)` on focused inputs and the quick-add box.
- Phone add button: `0 8px 20px` of violet at 45%.

**The Only-Floaters-Cast Rule.** If it doesn't float over other content, it has no shadow.

## Shapes

Laptop corners are gently rounded: 6px small controls, 8px buttons and inputs, 10px cards and popovers, 12px dialogs. The phone is rounder: 10/14/20px, 16px buttons, 19px chips, 24px sheets and hero card. Circles are reserved for the check, rings and dots. Tags use 4–5px corners. Category colour appears as an 8px dot (laptop) or a 3px left bar on phone cards.

## Components

### Buttons
Compact and confident. Laptop: 32px high, 0 12px, 8px radius, 600 13px; small 26px. Primary is solid violet with white text; secondary is card with a strong hairline; ghost is transparent secondary text; danger is solid red. Hover lightens to the bright variant or the hover tone; focus shows a 2px violet outline offset 2px. Phone: 52px, 16px radius, 16px text, pressed state scales to 0.98.

### Icon buttons and tool strip
30px square ghost buttons (`icon-btn`), hover tone background. On task rows the tools (complete, reschedule, defer, more) sit in a raised strip that fades in on row hover or focus.

### Chips
26px, raised fill, hairline border, 12px 500 text with a 14px icon. `set` darkens the text; `open` borders violet. Phone chips are 38px pills; `on` is violet-soft with a violet border.

### Tags and badges
Uppercase 10.5px labels on a soft tint: repeat (blue), rescheduled (gold). Source badges (Recall, Valtr, Classroom) are neutral: tertiary text on the raised tone with a 12px Tabler icon (brain, key, school), per the Every-Hue-Means-Something Rule.

### Severity pills
Mono 600 10.5px, 5px radius: LOW green, MED gold, HIGH violet, LIFE red, each on its soft tint.

### Inputs
Card fill, strong hairline, 8px radius, 7px 10px padding, 13px text; focus is a violet border plus the 3px soft glow. Phone inputs are 14px radius, 16px text, 13px 14px padding.

### Task row (laptop signature)
The check circle (18px, 1.5px ring in the severity colour, fills on done) leads; then title and a meta line (category dot, tags, source badge, note); then severity, due and PP columns. Rows hover to the hover tone with an 8px radius; completing slides the row out right and floats the earned PP in gold.

### Task card (phone signature)
A 20px-radius card with a 3px category bar on the left, a 32px severity check, title and meta, and due/PP stacked on the right. Swipe right to complete (green), left to reveal Defer (blue) and Move (gold).

### Toasts and snacks
Raised surface, pop shadow, a 30px tinted icon square in the signal colour, title and one-line body, optional violet Undo.

## Do's and Don'ts

### Do:
- **Do** use the CSS custom properties in `css/tokens.css` (`--accent`, `--gold`, `--card`, `--border`…) so light and dark themes both work.
- **Do** set PP, times and counts in `var(--mono)`.
- **Do** show what a task is worth (gold `+N`) and what slipping costs (red) right where the decision is made.
- **Do** keep laptop and phone in step: a new row element on `js/views/tasks.js` needs its counterpart in `js/phone/task-ui.js`.
- **Do** use Tabler outline icons (`ti ti-*`) at the established sizes.

### Don't:
- **Don't** introduce a new hue, or use a signal colour for something that isn't its game meaning.
- **Don't** add shadows to inline surfaces (rows, cards, chips); use tonal layers and hairlines.
- **Don't** use decorative gradients; the phone hero card's single violet glow is the only one.
- **Don't** hide PP or penalties behind a click.
- **Don't** add a confirmation dialog to capture or completion; undo covers mistakes.
