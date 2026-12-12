---
name: Motion
description: The Ultimate Lock-In App. A scored game over everything the owner has to do, dressed as a floodlit matchday.
colors:
  night-ground: "#070B1F"
  night-panel: "#0B1130"
  night-card: "#0F173A"
  night-elev: "#18214A"
  night-hover: "#1C2754"
  ticker-black: "#04071A"
  hairline: "rgba(255, 255, 255, 0.08)"
  hairline-strong: "rgba(255, 255, 255, 0.16)"
  text-primary: "#F8F9FF"
  text-secondary: "#B2BADE"
  text-tertiary: "#8C96C4"
  tang: "#FF6D00"
  tang-hi: "#FF8A33"
  flood: "#FFE600"
  derby: "#FF2D55"
  derby-fill: "#E0123A"
  red-deep: "#2A0C1F"
  pitch: "#00D45E"
  cyan: "#00E5FF"
  violet: "#8B5CFF"
  violet-ink: "#A98BFF"
  red-ink: "#FF4D6D"
  on-flood: "#070B1F"
  tier-ink: "#0B1130"
  day-ground: "#EEF1FB"
  day-card: "#FFFFFF"
  day-elev: "#E6EAF7"
  day-border: "#DADFF0"
  day-text: "#0B1130"
  day-text-secondary: "#3E4770"
  day-text-tertiary: "#5E6790"
  day-tang: "#E85F00"
  day-tang-ink: "#B84A00"
  day-flood: "#FFD600"
  day-gold-ink: "#8A6A00"
  day-derby: "#E0123A"
  day-red-ink: "#B80D30"
  day-red-deep: "#FDE7EC"
  day-pitch: "#00A347"
  day-pitch-ink: "#007A36"
  day-cyan: "#0091AD"
  day-cyan-ink: "#00728A"
  day-violet: "#6A3BF0"
  day-violet-ink: "#5A2FD6"
typography:
  page-heading:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "42px"
    fontWeight: 900
    lineHeight: 0.86
    letterSpacing: "0"
  phone-title:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "36px"
    fontWeight: 900
    lineHeight: 0.95
    letterSpacing: "0.2px"
  dialog-title:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "24px"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "0.2px"
  plate:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "17px"
    fontWeight: 900
    lineHeight: 1.15
    letterSpacing: "0.3px"
  ui-label:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "13px"
    fontWeight: 800
    lineHeight: 1.5
    letterSpacing: "0.6px"
  score-display:
    fontFamily: "Anton, Barlow Condensed, sans-serif"
    fontSize: "54px"
    fontWeight: 400
    lineHeight: 0.95
    letterSpacing: "0.5px"
  score-figure:
    fontFamily: "Anton, Barlow Condensed, sans-serif"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.4px"
  task-title:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14.5px"
    fontWeight: 700
    lineHeight: 1.5
  phone-task-title:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15.5px"
    fontWeight: 650
    lineHeight: 1.3
  body:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  meta:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  plate: "3px"
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "14px"
  hero: "16px"
  sheet: "18px"
  pill: "99px"
spacing:
  page-gutter: "28px"
  phone-gutter: "16px"
  row-gap: "6px"
  rail-gap: "12px"
  card-pad: "14px 16px"
components:
  button-primary:
    backgroundColor: "{colors.flood}"
    textColor: "{colors.on-flood}"
    typography: "{typography.ui-label}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "34px"
  button-secondary:
    backgroundColor: "{colors.night-card}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "34px"
  button-danger:
    backgroundColor: "{colors.derby-fill}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "34px"
  phone-button-primary:
    backgroundColor: "{colors.flood}"
    textColor: "{colors.on-flood}"
    rounded: "{rounded.lg}"
    height: "54px"
    width: "100%"
  plate:
    backgroundColor: "{colors.tang}"
    textColor: "{colors.on-flood}"
    typography: "{typography.plate}"
    rounded: "{rounded.plate}"
    padding: "3px 14px"
  plate-overdue:
    backgroundColor: "{colors.derby-fill}"
    textColor: "{colors.text-primary}"
  nav-item-active:
    backgroundColor: "{colors.tang}"
    textColor: "{colors.on-flood}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  tier-tag:
    textColor: "{colors.tier-ink}"
    typography: "{typography.score-figure}"
    rounded: "{rounded.md}"
    padding: "0 8px"
    height: "30px"
  tier-tag-late:
    backgroundColor: "{colors.derby-fill}"
    textColor: "{colors.text-primary}"
  task-row:
    backgroundColor: "{colors.night-card}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.lg}"
    padding: "9px 12px"
  task-row-overdue:
    backgroundColor: "{colors.red-deep}"
    padding: "8px 11px"
  chip:
    backgroundColor: "{colors.night-elev}"
    textColor: "{colors.text-secondary}"
    rounded: "5px"
    padding: "0 9px"
    height: "26px"
  input:
    backgroundColor: "{colors.night-panel}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "7px 10px"
  dialog:
    backgroundColor: "{colors.night-card}"
    rounded: "{rounded.xl}"
    width: "460px"
  phone-sheet:
    backgroundColor: "{colors.night-panel}"
    rounded: "{rounded.sheet}"
---

# Design System: Motion

## Overview

**Creative North Star: "Matchday"**

Motion is played under floodlights. The ground is a night-match navy lit by two soft glows, orange from the top left and violet from the top right, and everything on it is dressed in cartoon kit colours and broadcast chrome: slanted TV-graphic plates, condensed italic captions, a red LATEST ticker, a W/D/L scoreline, player-card finishes on the points. The world is modelled on the owner's own FC Universe app, so the to-do list reads like a team sheet on the night of a fixture rather than a neutral productivity tool.

It is still an operating tool. Rows are cards in a calm stack; the loud parts are reserved for state that matters: what is overdue, what is next, how many points a task is worth right now. Kit colours each carry one job and are used as fills and borders; small text uses a deeper ink variant of the same hue so it stays legible. A daytime kit (light theme) keeps every role and swaps the navy for a pale blue-white ground. The phone is the same world at thumb scale: a striped hero player card, plated sections, a bottom nav with an orange pill and a tilted yellow action button.

**Key Characteristics:**
- Floodlit night navy ground with an orange and violet radial glow; a pale daytime kit with identical roles.
- One job per kit colour: orange is where you are, yellow is the action you take, red is danger and overdue, green is done, cyan is upcoming, violet is the biggest rewards.
- Broadcast chrome: skewed plates at -12deg, condensed uppercase labels (italic only on headings), Anton numerals, a scrolling ticker.
- Points as player-card finishes: bronze, silver, gold, elite.
- Overdue is the one thing allowed to turn a whole card red.

## Colors

Saturated kit colours on a deep navy pitch, each hue owning a single meaning, with paired ink tones for text.

### Primary
- **Tang Orange** (#FF6D00; day #E85F00): where you are. The active sidebar pill, the phone nav icon pill, the default plate, today's group plate, active segments and chips, the level title, streak days. Text set in orange uses **Tang Ink** (#FF8A33; day #B84A00).
- **Floodlight Yellow** (#FFE600; day #FFD600): the action you take. Primary buttons, the focus ring and caret, the dashed quick-add border, the level badge and progress ring, NEXT UP tags, the tomorrow plate, the current week's bar. Text on yellow is always navy (#070B1F; day #0B1130). In the day kit, yellow text becomes **Gold Ink** (#8A6A00) and the focus ring and caret switch to Tang.

### Secondary
- **Derby Red** (#FF2D55 border, #E0123A fill; day #E0123A): danger and overdue. Overdue row borders, the overdue plate, late tier tags, the LATEST ticker tag, danger buttons, missed history icons, negative bars. White text on the #E0123A fill; small red text uses **Red Ink** (#FF4D6D; day #B80D30). The overdue card ground is **Red Deep** (#2A0C1F; day #FDE7EC).
- **Pitch Green** (#00D45E; day #00A347, ink #007A36): done and earned. Ticked checkboxes, the Today ring, positive PP, the W in W/D/L, switches when on.
- **Broadcast Cyan** (#00E5FF; day #0091AD, ink #00728A): upcoming and informational. This-week plate, week and month bars, repeat tags, deferred status, the elite tier's inset rim.
- **Elite Violet** (#8B5CFF; day #6A3BF0, ink #A98BFF / #5A2FD6): the biggest rewards. Later plate, high severity, the right half of the floodlight glow, the thin violet pinstripe in the kit stripes.

### Neutral
- **Night Ground** (#070B1F; day #EEF1FB): page background under the glow.
- **Night Panel** (#0B1130; day #FFFFFF): sidebar, rail, inputs, sheet and dialog footers.
- **Night Card** (#0F173A; day #FFFFFF): rows, tiles, dialogs, popovers, toasts.
- **Night Elev** (#18214A; day #E6EAF7) and **Night Hover** (#1C2754; day #DEE3F4): chips, stat wells, empty bars; hover state.
- **Hairlines** (rgba(255,255,255,0.08) and 0.16; day #DADFF0 and #C3CAE3).
- **Text** (#F8F9FF / #B2BADE / #8C96C4; day #0B1130 / #3E4770 / #5E6790): primary, secondary, tertiary.
- **Ticker Black** (#04071A): the ticker strip stays night-dark in both kits.

### Named Rules
**The One Job Rule.** Each kit colour means one thing everywhere it appears. If a new element needs colour, it takes the colour of its meaning, never one picked for variety.

**The Fill and Ink Rule.** Kit colours are for fills, borders, bars and rings. Any kit-coloured text smaller than a heading uses the matching ink token (`--tang-ink`, `--pitch-ink`, `--cyan-ink`, `--red-ink`, `--violet-ink`, and `--gold` for yellow), and text sitting on a kit fill uses `--on-accent` / `--on-flood` (navy) or white on Derby.

**The Yellow Means Go Rule.** Floodlight Yellow is the only colour of a primary action, and a primary button always carries navy text, never white.

## Typography

**Display Font:** Anton (fallback Barlow Condensed), for every number that is a score: PP values, tier tags, levels, KPIs, counts, streaks.
**Heading and Label Font:** Barlow Condensed 600 to 900, upright and italic, uppercase, for headings, plates, buttons, nav, chips, tile headers, due times and all UI chrome. It is the broadcast caption voice.
**Body Font:** Inter 400 to 700, for reading: task titles, notes, inputs, dialog copy, meta lines.

All three are self-hosted through @fontsource (Inter 400/500/600/700, Anton 400, Barlow Condensed 600/700/800/900 plus 700/800/900 italic on the laptop and 800/900 italic on the phone), because the CSP allows only `font-src 'self' data:`. Body numerals are tabular.

### Hierarchy
- **Page heading** (Barlow Condensed 900 italic, 42px, line-height 0.9, uppercase): one per laptop page; the count beside it is set as an outline (2px text stroke, transparent fill).
- **Phone title** (Barlow Condensed 900 italic, 36px, 0.95): phone screen headers; pushed screens use 28px.
- **Dialog and sheet title** (Barlow Condensed 900 italic, 24px laptop, 26px phone sheet).
- **Plate** (Barlow Condensed 900, 17px, 0.3px tracking, uppercase, upright inside the skewed slab): group and section names.
- **Nav and buttons** (Barlow Condensed 800 upright, 15 to 16.5px laptop; 900 italic 19px for phone full-width buttons).

**Italic rule:** italic is reserved for headings (19px and up). Labels, nav, chips, plates and sums stay upright, which keeps the broadcast voice without shouting.
- **UI label** (Barlow Condensed 800, 12 to 14px, 0.3 to 0.8px tracking, uppercase): field labels, tile headers, chips, tags, due times.
- **Score display** (Anton, 54px level total; 32 to 34px streak and KPI values; 24 to 26px rings and W/D/L; 17 to 20px tier tags and inline figures).
- **Task title** (Inter 700, 14.5px, single line with ellipsis on laptop; Inter 650, 15.5px/1.3, two-line clamp on phone).
- **Body** (Inter 400, 14px/1.5 laptop, 15px/1.45 phone) and **Meta** (Inter, 12.5px, secondary or tertiary colour).

### Named Rules
**The Three Voices Rule.** Anton speaks numbers, Barlow Condensed speaks labels and chrome, Inter speaks sentences. A task title is a sentence; a due time is a label; a PP value is a number.

## Layout

The laptop app is a three-column grid: a 236px sidebar, a fluid main column, and a 330px right rail. Below 1200px the rail is dropped. Pages that do not need the rail (`.no-rail`) run two columns.

The main column scrolls under a sticky top bar (92% ground with a 10px backdrop blur) that holds only the 30px LATEST ticker; this week's results live in the rail's This week tile. Page content uses a 28px horizontal gutter: page head (20px top, 14px bottom), quick add, filters, then task groups. Task rows stack with a 6px gap; group heads have 14px above and 8px below. The rail is 18px by 16px padded with tiles 12px apart; small tiles sit in a two-column grid. Stats uses four KPI tiles and a 3:2 grid that collapses to one column below 1100px.

The phone is a single scrolling screen with a 16px gutter, a 66px bottom nav plus safe-area inset, and pushed screens that slide over the tabs from the right. Sections are 24px apart; task cards stack with an 8px gap. Touch targets are 44px or larger.

## Elevation & Depth

Depth is mostly tonal: ground, panel, card, elev, hover step up in lightness, separated by hairlines. Shadows are reserved for things that float or that you press.

**Shadow Vocabulary**
- **Pop** (`0 16px 40px -10px rgba(0,0,0,0.7), 0 2px 6px rgba(0,0,0,0.35)`; day `0 16px 40px -12px rgba(11,17,48,0.25), 0 2px 6px rgba(11,17,48,0.08)`): popovers, menus, dialogs, toasts.
- **Button glow** (`0 6px 18px -8px rgba(255,230,0,0.75)`; day `0 6px 16px -8px rgba(160,130,0,0.6)`): primary buttons and the phone action button.
- **Nav glow** (`0 8px 20px -8px rgba(255,109,0,0.75)`; day `0 8px 18px -8px rgba(232,95,0,0.6)`): the active sidebar pill and the active phone nav icon.
- **Card ring** (`0 0 0 4px var(--card)`): a cutout ring that seats the level badge and progress ring onto the kit stripes.

The page ground carries the **floodlight glow**: two radial gradients, orange (13% alpha) at the top left and violet (16% alpha) at the top right, fixed behind the content; halved in the day kit.

### Named Rules
**The Floodlight Rule.** Glows are coloured by the thing that casts them (yellow under the primary action, orange under the active nav). Neutral surfaces stay flat and tonal.

## Shapes

Corners are gently rounded and consistent: 6px for small controls and icon buttons, 8px for buttons, inputs, tier tags and nav pills, 12px for task rows and toasts, 14px for tiles, dialogs and board columns, 16px for the phone hero, 18px for the top of phone sheets, and full pills only for progress bars. Plates and NEXT UP tags are nearly square (3px) and slanted with `skewX(-12deg)`; their text is counter-skewed so it stays upright. Streak day blocks share the same skew.

Small markers are diamonds: category dots, ticker bullets and colour swatches are squares rotated 45deg. The kit stripes (`repeating-linear-gradient(115deg, …)`: tang, white, tang, with a thin violet pinstripe) appear only as a horizontal band across the top of the player card, the level card and the phone hero.

Stat tiles, KPIs and category cards are outlined with a 2px border in their meaning colour (`--c`) rather than filled. Quick add and the new-category card use a 2px dashed yellow border at 50 to 55% strength that turns solid on focus or hover.

## Components

### Buttons
Broadcast captions you can press. Barlow Condensed 800 italic 15px uppercase, 34px tall, 14px horizontal padding, 8px radius.
- **Primary:** Floodlight Yellow fill and border, navy text, button glow; hover brightens 6%; active nudges down 1px. Keyboard hints inside it use navy at 35%/75%.
- **Secondary (default):** card fill, strong hairline, primary text; hover moves to the hover tone.
- **Ghost:** transparent, secondary text; hover fills.
- **Danger:** Derby fill (#E0123A) with white text.
- **Small:** 28px tall, 13px.
- **Disabled:** 45% opacity, no movement.
- **Phone:** full width, 54px, 12px radius, 900 italic 19px; press scales to 0.98. Phone danger is a soft red fill with a 2px red inset and red-ink text. A success state turns the primary green.

### Plates (signature)
The TV-graphic caption. An inline slab skewed -12deg, 3px radius, 3px by 14px padding, Barlow Condensed 900 italic 17px, text counter-skewed upright. Default Tang with navy text. Task groups colour their plate by due bucket: overdue Derby with white, today Tang, tomorrow Yellow with navy, this week Cyan with near-black, later Violet. Phone sections use the same plates (neutral elev by default; overdue, today, tomorrow coloured).

### Tier tags (signature)
The points a task is worth, finished like a player card. Anton 20px in a 30px tall, 62px minimum tag with an 8px radius and navy ink. Finish by value (from `tierOf`): **bronze** under 100 PP, **silver** 100 to 199, **gold** 200 to 399 (vertical metallic gradients), **elite** 400 and up (deep violet gradient, white text, 2px cyan inset rim). **Late** tags are solid Derby with white text. Negative values use soft red with a red inset; zero uses soft cyan.

### Task rows
Cards in a stack, not table lines. Card fill, 1px hairline, 12px radius, 9px by 12px padding, 12px internal gap: checkbox, title and meta, hover tools, due time, tier tag.
- **Checkbox:** 21px (30px on phone), 6px radius, 2.5px border in the task's category colour; hover tints it 22%; done fills Pitch Green with a check and scales to 1.1.
- **Title** Inter 700; **meta** line holds the category name in condensed caps, notes, and tags (repeat in cyan ink, rescheduled in gold, source neutral).
- **NEXT UP:** the soonest task due today wears a small skewed yellow tag with navy text after its title.
- **Due time:** Barlow Condensed 800 16px; red ink when late, gold when soon.
- **Hover tools** appear in an elev pill on hover or focus-within.
- **Overdue:** the whole row turns Red Deep with a 2px Derby border (padding drops 1px to hold size).
- **Phone:** swipe right to complete (green ground), left to reveal defer (cyan) and reschedule (gold); titles clamp to two lines.

### Quick add
The one place you type. A card with a 1.5px dashed yellow border (40% strength), 12px radius, a yellow plus icon and a 15px Inter input. The chips row (category, severity, due, base, repeat, note, live PP estimate) stays folded until you click into quick add or press its shortcut, and folds away again when you click elsewhere with the title empty. Focus turns the border solid yellow with a 3px soft-yellow ring.

Task rows show a severity badge only when it isn't Medium (the default), and the small timing note under the points tag only when it lowers the PP (late, rescheduled); the full reason stays in the tag's tooltip.

### Chips, segmented control, switch
- **Chips:** 26px, 5px radius, elev fill, condensed 800 13px uppercase; hover adds a strong border; open state borders yellow. Phone chips are 38px, 10px radius, and fill Tang when on.
- **Segmented control:** panel well with 2px padding; the selected segment fills Tang with navy text. Phone severity segments fill by severity (low green, med yellow, high tang, life-changing Derby).
- **Switch:** 34 by 20px track, white knob; on is Pitch Green.
- **Inputs:** panel fill, strong hairline, 8px radius; focus turns the border yellow with a 3px soft-yellow ring. Field labels are condensed 800 13px uppercase.

### Navigation
- **Laptop sidebar:** logo (orange disc with a white inner ring, two-line condensed wordmark), nav items in Barlow Condensed 800 italic 16.5px with Anton counts; the active item is a solid Tang pill with navy text and the nav glow; a hot count on the active item becomes a small Derby tag. Category items run upright and slightly smaller with diamond dots. The foot holds the **mini player card**: kit-stripe band, a yellow level ring seated on it, title and two stat wells.
- **Top bar:** just the **LATEST ticker**, leading with the stakes (the next auto-miss, the biggest reward on the table), then the streak and up to three recent results with repeats folded ("5× … missed"): a Derby tag, a masked scrolling track of condensed caps separated by yellow diamonds, paused on hover, stopped under reduced motion.
- **Page head:** the 42px condensed italic heading with its outlined count (what's due by tonight on Today), an upright condensed subline with the date and "up to +PP today", actions to the right.
- **Phone bottom nav:** five slots on a blurred panel; the active icon sits in a Tang pill with the nav glow; the centre slot is a 58px yellow action button rotated -6deg (icon counter-rotated) and seated with a 4px ground-coloured ring.

### Right rail tiles
- **No level card in the rail:** the sidebar player card already carries level, title, PP and streak, so the rail starts with the Today and Streak tiles. The This week tile header carries the week's net PP.
- **Today ring:** an 88px conic ring in Pitch Green with done, PP and missed figures below.
- **Streak:** Anton count, a row of seven skewed day blocks (Tang when kept, outlined for today).
- **This week:** cyan day bars (current day yellow, negative Derby), then a W/D/L split with Anton figures and a thin proportional bar.
- **How PP works:** a breakdown list with dashed separators ending in a gold total.
Tiles use the `.tile` outline: 2px border in their meaning colour, header icon in the same colour.

### Dialogs, sheets, popovers, toasts
- **Dialog:** 460px, card fill, strong hairline, 14px radius, pop shadow, 24px condensed italic title with a tang-ink icon, footer on the panel tone; enters with a 10px rise and 0.98 scale over 0.22s.
- **Phone sheet:** panel fill, 18px top corners, a 2px Tang top edge, a drag handle, a 26px title; slides up over 0.3s.
- **Popover and menu:** card fill, 12px radius, pop shadow, 6px padding; the active item is tang ink, danger items red ink.
- **Toast:** card fill, 12px radius, pop shadow, a 32px coloured icon square (success green, danger Derby, info soft cyan, level-up yellow with a 2px yellow border), a condensed italic title, and a yellow UNDO (tang ink in the day kit).

### Empty states and PP float
Empty states centre a tang-ink icon, a 24px condensed italic heading and a short Inter line. Completing a task floats the earned PP in Anton 26px yellow (green ink in the day kit) up and out over 1.1s.

## Do's and Don'ts

### Do:
- **Do** give each kit colour its one job: Tang for where you are, Yellow for the action, Derby for danger and overdue, Pitch for done, Cyan for upcoming, Violet for the biggest rewards.
- **Do** use kit colours as fills, borders, bars and rings, and the ink tokens (`--tang-ink`, `--pitch-ink`, `--cyan-ink`, `--red-ink`, `--violet-ink`, `--gold`) for small coloured text.
- **Do** put navy text (`--on-flood`) on Yellow, Tang, Pitch and Cyan fills, and white text on the Derby fill (#E0123A).
- **Do** set every score in Anton, every label and caption in Barlow Condensed uppercase, and every sentence in Inter.
- **Do** colour group and section plates by due bucket: overdue Derby, today Tang, tomorrow Yellow, this week Cyan, later Violet.
- **Do** finish points tags by value: bronze under 100, silver under 200, gold under 400, elite at 400 and above, late in solid Derby.
- **Do** keep the skew at `--skew` (-12deg) and counter-skew the text inside so it reads upright.
- **Do** stop the ticker and collapse animations under `prefers-reduced-motion`.
- **Do** keep fonts self-hosted through @fontsource; the CSP allows only `font-src 'self' data:`.

### Don't:
- **Don't** turn any card-scale surface red except an overdue task: overdue rows and cards are the only Red Deep surfaces with a full Derby border. Red elsewhere stays at tag, plate, icon or button scale.
- **Don't** set small text in a raw kit colour (for example Tang #FF6D00 or Cyan #00E5FF body text in the day kit); use its ink.
- **Don't** put white text on a yellow primary button.
- **Don't** add coloured side stripes (a thick left or right border) to rounded cards; mark state with a full border, a fill, a plate or a tag.
- **Don't** use the kit stripes anywhere except as the top band of the sidebar player card and the phone hero (28px tall there; today's done, earned, on-table and streak sit in one chip row inside the hero, with no separate today card).
- **Don't** load fonts from a CDN.
