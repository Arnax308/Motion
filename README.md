# 🚀 Motion (The Ultimate Lock-In App)

Welcome to **Motion**, the productivity app that gamifies your entire life so you actually get stuff done. It's a desktop app built with **Electron** and plain HTML, CSS and JavaScript.

## ✨ Features

- **📈 Productivity Points (PP):** Every task has a base PP. Finish 1h+ early for ×2, on time for ×1, late for ×½. Severity (×0.5 to ×5) and category weight (×0.5 to ×3) multiply it. Rescheduling halves it. Missing a task costs PP.
- **🏆 Levels and titles:** A new level every 300 PP, and a new title every few levels, from Casual Rookie to Life Prodigy.
- **🔥 Streaks:** Complete at least one task a day to keep your streak alive. Your best streak is tracked too.
- **⚡ Quick add:** Type a task, set category, severity, due time, base PP, repeat and a note with chips, and press Enter. Motion shows the most PP you can earn before you add it.
- **📋 Today and All tasks:** Tasks grouped into Overdue, Today, Tomorrow, This week and Later, as a list or as **Orbit**: now is a sun, tasks are planets that drift closer as their deadline nears, sized by PP, and overdue ones fall into the sun. Each task shows the PP you'd earn if you finished it right now.
- **🔁 Repeating tasks:** Daily and weekly tasks create their next copy automatically. If repeats go by while a task sits overdue (say the app was closed for a week), the next copy jumps to the next upcoming date and the skipped repeats cost half as many misses, rounded down: 7 ignored days cost 3 misses.
- **↩️ Undo:** Completing, missing, deferring, deleting and editing can all be undone from the toast or with Ctrl+Z.
- **📚 History:** Everything you've finished, missed or deferred, newest first, with search and filters.
- **📊 Stats:** Monthly PP, completion rate and misses compared with last month, a 26-week activity grid, PP per week, and a per-category breakdown.
- **🎉 Wins and losses you can feel:** Completing a task bursts and sends its points to your level ring; clearing the day rains confetti; a miss shakes and flashes red.
- **🔷 Today's shape:** A 3D geodesic in the side panel fills face by face as you finish today's tasks, and completes when the day is clear. Drag to spin it.
- **🏷️ Categories (in Settings):** Pick an icon, colour and PP weight, or hide a category from quick add.
- **🌗 Light and dark themes:** Follows your system setting, or pick one in Settings › Appearance. The sidebar folds to icons with `[`.
- **📱 Android app and accounts:** The same app on your phone, with deadline alerts, a morning summary and a streak reminder. Sign in with the same account on your phone and laptop and they stay in sync; anyone can make their own account.

Tasks more than 72 hours overdue are marked missed automatically.

## ⌨️ Shortcuts

| Key | Action |
| --- | --- |
| `N` | New task |
| `/` | Search history |
| `1`–`5` | Today, All tasks, History, Stats, Settings |
| `[` | Fold or unfold the sidebar |
| `Ctrl+Z` | Undo |
| `Esc` | Close a menu or dialog |

## 💻 How to run this

1. **Clone the repo:**
   ```bash
   git clone https://github.com/Arnax308/Motion.git
   cd Motion
   ```

2. **Install dependencies** (Electron, plus the fonts and icons, which are bundled so the app works offline):
   ```bash
   npm install
   ```

3. **Fire it up:**
   ```bash
   npm start
   ```
   On Windows you can also double-click `Run-Motion.bat`.

Your data lives in `data.json` next to the app. It's created on first run and never leaves your machine. To try the app against a different file, set `MOTION_DATA_FILE` to its path before starting.

**Backups and recovery:**
- On the first save of each day, Motion copies `data.json` into a `backups/` folder next to it and keeps the last 14 days.
- If `data.json` ever can't be read, the unreadable file is kept as `data.corrupt-<time>.json` and the newest good backup is restored automatically.
- Saves go through a temporary file, with retries if OneDrive or antivirus briefly locks the file.

### Windows app (.exe)

```bash
npm run dist:win
```
This makes two files in `dist/`: `Motion-Setup-<version>.exe`, an installer with Start menu and desktop shortcuts, and `Motion-Portable-<version>.exe`, a single file that runs without installing. They aren't code-signed, so Windows SmartScreen may warn the first time: choose **More info → Run anyway**.

The installed app keeps its data in your user profile (`%APPDATA%\motion-app\data.json`), not next to the code. On first launch it offers to copy in the `data.json` you used before; the original is only read.

## 🔄 Accounts and sync between laptop and phone

Sign in under **Settings › Account and sync** (Motion also offers it the first time it opens). Use the same email and password on your laptop and phone and they share your tasks, history and points. Anyone with the app can create their own account; each account sees only its own data. Without an account Motion still works fully, on that one device.

- **Signing in** on a device you've been using adds its tasks and history to the account. On a new install, the account's data comes down instead.
- **Signing out** syncs one last time, then clears the device back to a fresh start. If some changes couldn't upload (say you're offline), Motion tells you how many before you confirm.
- **Forgot password?** in the sign-in window emails a reset link.
- If a sign-in ends on its own (the password was changed on another device, for example), nothing on the device is lost: sign in again to carry on.

Each device keeps its full data and works offline. Whenever a device is online, it swaps changes with your other devices through a Firestore database:
- on start-up, before overdue tasks are auto-missed
- a couple of seconds after any change
- every minute while the app is open
- when the app regains focus

The phone also checks about every 15 minutes in the background.

Conflicts are settled per task, history entry and category, and the newer change wins. Completing a task always beats a missed or deferred version of the same task, so a laptop that auto-missed something offline won't undo a completion from your phone. PP and streaks are recalculated from history, so both devices always show the same numbers.

**One-time setup** (whoever builds the app does this once; the people using it just sign in):
1. Create a free project at [console.firebase.google.com](https://console.firebase.google.com).
2. Under **Authentication → Sign-in method**, enable **Email/Password**.
3. Create a **Firestore Database** in production mode. On its **Rules** tab, publish:
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{uid}/records/{record} {
         allow read, write: if request.auth != null && request.auth.uid == uid;
       }
     }
   }
   ```
4. Register a **Web app** under Project settings, then copy `js/sync-config.example.js` to `js/sync-config.js` and fill in its `apiKey` and `projectId`. These name your Firebase project and aren't secret: the rules above are what keep each person's data private.
5. Restart the desktop app and rebuild the phone app (and the Windows .exe if you share it). Settings shows your account and the sync status.

`js/sync-config.js` is gitignored. Without it, accounts and sync stay off and everything works locally.

To check accounts and sync against your project, run `node scripts/sync-check.js`. It makes a throwaway account, syncs two pretend devices through it and deletes it.

**Free-tier limits:** Firebase's free plan allows 50,000 reads and 20,000 writes a day across all accounts. Each open copy of Motion checks for changes once a minute, so roughly 15 to 20 people with the app open all day fit comfortably. Past that, upgrade the project to the pay-as-you-go plan.

**Upgrading from the shared sync key:** older builds linked devices with a `syncKey` instead of accounts. After updating, create an account on the laptop: everything on it is uploaded to the account. Then update the phone and sign in to the same account. The `syncKey` line can go from `js/sync-config.js`, and once every device is updated you can turn off **Anonymous** sign-in in Firebase and delete the old `spaces/...` rule and data.

## 📱 Android app

The phone app is the same code wrapped with [Capacitor](https://capacitorjs.com).

1. **Install the build tools once.** This puts a portable JDK 21 and the Android SDK in your user folder, with no admin rights needed:
   ```bash
   npm run setup:android
   ```
2. **Build the APK:**
   ```bash
   npm run mobile:build
   ```
   This creates `dist/Motion.apk`.
3. **Install it on your phone.** Either copy `dist/Motion.apk` to the phone and open it (allow installing unknown apps when asked), or connect the phone with USB debugging on and run:
   ```bash
   npm run mobile:install
   ```
4. **Allow notifications and alarms** on first launch. Alert timing is set in **More → Settings**.

**Alerts:**
- Before a deadline (1 hour by default, or 15 minutes, 30 minutes or 2 hours)
- When it's due
- A morning summary at 8:00
- A streak reminder at 8 PM, only if you haven't finished anything that day

## 📦 Releasing

```bash
npm run release              # 2.1.0 -> 2.1.1
npm run release -- minor     # 2.1.0 -> 2.2.0
npm run release -- current   # rebuild this version without bumping
```
This bumps the version (and the Android version code), runs the tests, builds the Windows installer, the portable exe and the APK, and copies them into `Motion-releases/<version>/` next to the repo folder. Then on GitHub: **Releases → Draft a new release**, tag `v<version>`, and attach the three files.

It stops first if `js/sync-config.js` has no Firebase project, or has anything besides `apiKey` and `projectId` (such as an old `syncKey`), since that file ships inside the downloads.

The APK is a debug build, signed with this computer's debug key: a later APK built on another computer can't install over it.

## 🔗 Connections to your other apps (laptop only)

The laptop app makes tasks from your other apps; the phone gets them through sync. Settings ›
Connections shows how each one is doing. All three are optional: if you don't use an app,
Motion quietly skips it and shows it as "Not connected".

- **Recall** (DSA revision, `http://127.0.0.1:8000`): one task a day, "Revise N DSA problems",
  that completes itself when you finish the day's reviews. On a day with nothing due, Recall
  picks a couple of problems you haven't touched in a while. `RECALL_URL` picks another port.
- **Cipher** (passwords, formerly Valtr): Cipher writes `rotation.json` next to its vault (site
  names and rotation dates only). A password due for rotation within 15 days, or overdue,
  becomes "Change your <site> password", at most 3 at a time. Changing the password in Cipher
  completes it; a login marked "don't care" in Cipher never gets a task. If one
  is missed (72 h overdue) it costs 5 PP and comes straight back, due the next night, until
  the password is changed.
  Motion looks for `../Password-Manager-ML-main/desktop/rotation.json`; `VALTR_ROTATION_FILE`
  points elsewhere.
- **Google Classroom**: assignments with a due date, from classes where you are a *student*
  (classes you teach or TA are skipped). The teacher moving the date moves the task; turning
  the assignment in completes it. Set up once: in Google Cloud, turn on the Classroom API and
  create an OAuth client of type *Desktop app*; in Settings › Connections choose its JSON file,
  then Sign in. Access is read-only; the sign-in is kept in Motion's profile folder, encrypted
  with Windows' keychain. If the OAuth consent screen is in *Testing*, Google signs you out
  every 7 days.

These tasks carry a small badge saying where they came from. Recall and Classroom tasks have
an Open action (Recall's review page; the assignment in Classroom, also on the phone). Rename a
task or change its note and Motion keeps your version; the fields you didn't touch keep
following the app. A check running in the background never costs you Ctrl+Z.

Task titles (including Valtr site names and class names) sync to your account in the Firebase project.

For a test run that can't touch your real data or phone: set `MOTION_DATA_FILE` to a copy,
`MOTION_USER_DATA` to an empty folder and `MOTION_NO_SYNC=1`.

## 🧪 Tests

```bash
npm test
```

These cover:
- the points rules, streaks and repeat catch-up
- two-device sync against a fake server: offline edits, conflicts, undo and large uploads
- accounts: sign-in, token refresh, sign-outs Firebase forces, and data joining an account
- alert scheduling
- the data file's save, backup and recovery logic

## 🗂️ Project layout

- `main.js` and `preload.js`: the Electron window, single-instance lock and the bridge to the page
- `data-file.js`: safe loading and saving of `data.json`, with daily backups and corrupt-file recovery
- `index.html`: the app shell
- `css/`: design tokens (dark and light), shared components, and page styles
- `js/engine.js`: the rules for PP, levels, streaks and task lifecycle
- `js/store.js`: loading, saving, data migrations, undo and change tracking for sync
- `js/platform.js`: storage for Electron, Android and the browser preview
- `js/auth.js`: email and password accounts through Firebase Auth's REST API
- `js/sync-core.js`, `js/sync.js`, `js/firestore.js`, `js/sync-client.js`: merging, the sync loop, the Firestore REST client, and signing in and out and when to sync
- `js/alerts-core.js`, `js/alerts.js`, `js/mobile.js`: phone alerts and Android glue
- `connections.js` (main process), `js/recall*.js`, `js/sources*.js`, `js/valtr-core.js`, `js/classroom-core.js`: tasks from Recall, Valtr and Google Classroom
- `runners/background-main.js`: the Android background sync that runs while the app is closed
- `android/`, `capacitor.config.json`, `scripts/`: the Android project and its build and setup scripts
- `js/ui.js`: popovers, dialogs, toasts and the date and time picker
- `js/views/`: the Tasks, History, Stats, Categories and Settings pages
- `js/app.js`: navigation, sidebar, the right-hand summary panel and shortcuts
- `test/`: Node test suites (`npm test`)

## 🤝 Contributing

Found a bug or want to make the UI look even more premium? Drop a pull request.

---
Stop procrastinating, lock in, and let's get those points! 🏆🔥
