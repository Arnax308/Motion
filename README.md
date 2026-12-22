# Motion

Motion is a task manager that scores your day. Every task is worth Productivity Points (PP), which depend on when you finish it, how important it is and which category it belongs to. Points add up to levels and titles, and a daily streak rewards consistency.

Motion runs on Windows and macOS (Electron) and Android (Capacitor) from one codebase. It works fully offline, and an optional account keeps your Windows laptop and phone in sync.

**[⬇ Download the latest version](https://github.com/Arnax308/Motion/releases/latest)** for Windows, Mac or Android, then follow the [install steps](#download) below.

## Download

All builds are on the **[latest release page](https://github.com/Arnax308/Motion/releases/latest)**. Open it and scroll down to **Assets**.

| Platform | File | Choose it if |
| --- | --- | --- |
| Windows | `Motion-Setup-<version>.exe` | You want Motion installed, with shortcuts and automatic updates. **Recommended.** |
| Windows | `Motion-Portable-<version>.exe` | You'd rather run one file without installing, e.g. from a USB drive. Updates are downloaded by hand. |
| Mac | `Motion-<version>-mac-arm64.dmg` | Your Mac has an Apple chip (M1 or newer). |
| Mac | `Motion-<version>-mac-x64.dmg` | Your Mac has an Intel processor. |
| Android | `Motion-<version>-android.apk` | You want Motion on your phone. |

The other files on the release page (`latest.yml` and the `.blockmap`) are used by automatic updates; you don't need to download them.

### Windows

1. Download `Motion-Setup-<version>.exe` from the release page.
2. Open it. Motion isn't code-signed, so Windows may show **"Windows protected your PC"**. Select **More info → Run anyway**.
3. Choose where to install it and finish the installer. Motion opens, with Start menu and desktop shortcuts.
4. A short tour explains how PP works. You can replay it later from **Settings**.

Closing the window keeps Motion running in the tray; right-click the tray icon to quit. **Settings › Window** turns this off, or makes Motion start with Windows.

### Mac

Not sure which chip your Mac has? Apple menu → **About This Mac**: "Chip: Apple M…" means `arm64`, "Processor: … Intel" means `x64`.

1. Download the `.dmg` for your Mac from the release page.
2. Open it and drag **Motion** onto **Applications**.
3. Open Motion from Applications. It isn't signed with an Apple Developer certificate, so macOS stops it the first time:
   - **macOS 15 Sequoia and later:** click **Done**, open **System Settings → Privacy & Security**, scroll down and click **Open Anyway** next to Motion.
   - **Older macOS:** right-click Motion in Applications, choose **Open**, then **Open** again.
4. If macOS says **"Motion is damaged and can't be opened"**, open Terminal, run `xattr -cr /Applications/Motion.app`, and open Motion again. This only clears the "downloaded from the internet" flag.

Closing the window keeps Motion running in the menu bar; quit from its menu bar icon or with ⌘Q. **Settings › Window** turns this off, or makes Motion open when you log in.

### Android

1. On your phone, open the release page and download `Motion-<version>-android.apk`.
2. Open the downloaded file. If Android asks, allow your browser or file manager to **install unknown apps**, then go back and tap **Install**.
3. If Play Protect warns that the app is from an unknown developer, tap **More details → Install anyway**.
4. Open Motion and allow notifications so you get deadline alerts.

### Use it on both laptop and phone

Create an account in **Account and sync** (in **Settings** on Windows, under the **You** tab on Android) on one device, then sign in with the same email and password on the other. Tasks, progress and history sync both ways. Without an account, each device keeps its own data. Sync isn't available on Mac yet: the Mac app keeps its tasks on that Mac.

### Updating from an older version

Install the new version over the old one. Your tasks and progress are kept. On Windows, run the new installer; on a Mac, drag the new Motion into Applications and choose **Replace**; on Android, open the new APK and tap **Update**.

### Updates

From version 2.3.0, Motion checks the Releases page for new versions. The installed Windows app downloads an update in the background and asks to restart; if you choose **Later**, it installs the next time Motion closes. The portable executable, the Mac app and the Android app show a message with a download link instead (the Mac app can't replace itself without an Apple Developer certificate). **Settings › Updates** shows your version and checks on demand. Versions before 2.3.0 have to be updated by hand once.

## Features

**Scoring**
- **Productivity Points.** Each task has a base PP, capped by its priority: Low 50, Medium 100, High 200, Life changing 500. Finishing 24 hours or more before the deadline earns ×1.5, on time ×1 and late ×½; rescheduling halves it again. The category's weight multiplies the result. A missed task costs what it could have earned.
- **Levels and titles.** Level 2 takes 500 PP and each level after takes 250 more than the one before, through 13 titles from Casual Rookie to Motion Master.
- **Undo from History.** Anything completed, missed or deferred in the last 3 days can be undone, which puts the task back on the list.
- **Streaks.** Completing at least one task a day keeps the streak going. The best streak is recorded.
- **Automatic misses.** Tasks more than 72 hours overdue are marked missed.

**Planning**
- **Quick add.** Type a task, set its category, severity, due time, base PP, repeat and note, and press Enter. The maximum PP it can earn is shown before it is added.
- **One task list.** Tasks are grouped into Overdue, Today, Tomorrow, This week and Later; any group can be folded away. Shown as a list or as Orbit, where tasks circle a sun and move closer as their deadlines approach.
- **Task details.** Clicking a task opens it in place: its full note, due date, priority, category weight, when it repeats next, and what it earns a day early, on time or late.
- **Repeating tasks.** A task can repeat every day, every 1–4 weeks, every 1–12 months or every year, or only on dates you pick. Each occurrence is created when the previous one is resolved. Monthly and yearly tasks keep their day of the month, falling back to the month's last day when it is shorter. Repeats skipped while a task was overdue count as half as many misses, rounded down. The **Repeating** button above the list shows every repeating task and when it is next due.
- **Undo.** Completing, missing, deferring, deleting and editing can be undone from the notification or with Ctrl+Z.

**Review**
- **History.** Every completed, missed and deferred task, with search and filters.
- **Stats.** Monthly PP, completion rate and misses against the previous month, a 26-week activity grid, PP per week and a per-category breakdown.
- **Today's shape.** A 3D geodesic in the side panel fills in as the day's tasks are completed.

**Customisation**
- **Categories.** Choose an icon, colour and PP weight for each category, or hide one from quick add.
- **Themes.** Light and dark themes, following the system setting by default.
- **Tray and startup.** Closing the window keeps Motion running in the tray (the menu bar on a Mac), so sync and automatic misses carry on; quit from its icon. Motion can also start when you sign in, hidden there. Both are switches in **Settings › Window**; staying in the tray is on and starting at sign-in is off by default.
- **Tour.** A short illustrated tour on first launch explains how PP works. Replay it from Settings.

**Android**
- The full app with its own phone interface.
- Alerts before a deadline (15 minutes to 2 hours, 1 hour by default) and when a task is due.
- A morning summary at 8:00 and a streak reminder at 20:00 if nothing has been completed that day.
- Background sync about every 15 minutes while the app is closed.

### Keyboard shortcuts (Windows and Mac)

| Key | Action |
| --- | --- |
| `N` | New task |
| `/` | Search history |
| `1`–`4` | Tasks, History, Stats, Settings |
| `[` | Collapse or expand the sidebar |
| `Ctrl+Z` (`⌘Z` on a Mac) | Undo |
| `Esc` | Close a menu or dialog |

## Accounts and sync

An account is optional. Without one, Motion keeps everything on the device. The released Mac app doesn't have accounts or sync yet.

To sync, open **Settings › Account and sync** and create an account with an email address and password, then sign in with the same account on your other devices. Motion also offers to sign in the first time it opens. Each account can only read its own data.

- **Signing in** on a device that already has tasks adds them to the account. On a new installation, the account's data is downloaded instead.
- **Signing out** performs a final sync and then clears the device. If any changes could not be uploaded, Motion shows how many before you confirm.
- **Forgotten passwords** can be reset from the sign-in window.

Every device keeps a full copy of its data and works offline. Devices sync at start-up, shortly after each change, every minute while open, and when the app regains focus. Conflicts are resolved per record and the most recent change wins, except that a completion always takes precedence over a miss or deferral of the same task. Points and streaks are recalculated from history, so every device shows the same totals.

## Integrations (optional)

On Windows, Motion can create tasks from three other applications. Tasks they create sync to the phone like any other. All three are optional; when an application is not available, Motion skips it and **Settings › Connections** shows it as "Not connected".

- **Recall** (spaced-repetition DSA practice, at `http://127.0.0.1:8000`). Creates one daily revision task that completes itself when the day's reviews are done. Set `RECALL_URL` to use a different port.
- **[Cipher](https://github.com/Arnax308/Cipher)** (password manager). Reads the `rotation.json` file Cipher writes beside its vault, which contains only site names and rotation dates. Up to three passwords due for rotation within 15 days become tasks, and changing a password in Cipher completes its task. A missed rotation costs 5 PP and the task returns the next day. When running from source, Motion looks for `../Password-Manager-ML-main/desktop/rotation.json`; set `VALTR_ROTATION_FILE` to use a different path.
- **Google Classroom.** Assignments with a due date from classes in which you are a student. Changes to the due date update the task, and turning the assignment in completes it. Setup: enable the Classroom API in a Google Cloud project, create an OAuth client of type *Desktop app*, then choose its JSON file in **Settings › Connections** and sign in. Access is read-only, and the token is stored in Motion's profile folder, encrypted with Windows Data Protection (DPAPI).

If you rename a task or edit its note, Motion keeps your version while continuing to update the fields you did not change.

## Building from source

### Requirements

- Node.js 20 or later
- Windows, for the desktop builds
- For Android builds, a JDK and the Android SDK, which `npm run setup:android` installs

### Run the desktop app

```bash
git clone https://github.com/Arnax308/Motion.git
cd Motion
npm install
npm start
```

On Windows, `Run-Motion.bat` starts the app as well.

When run from source, data is stored in `data.json` in the project folder. The installed app stores it in `%APPDATA%\motion-app\data.json` and, on first launch, offers to import an existing `data.json`. Set `MOTION_DATA_FILE` to use a different file.

Motion protects the data file in three ways:
- On the first save of each day it copies `data.json` into `backups/` and keeps the last 14 copies.
- If `data.json` cannot be read, the file is kept as `data.corrupt-<time>.json` and the newest valid backup is restored.
- Saves are written to a temporary file first and retried if another process briefly locks the file.

### Windows build

```bash
npm run dist:win
```

Produces `Motion-Setup-<version>.exe` and `Motion-Portable-<version>.exe` in `dist/`.

### Mac build

The Mac app has to be built on a Mac:

```bash
npm run dist:mac
```

Produces `Motion-<version>-mac-arm64.dmg` and `Motion-<version>-mac-x64.dmg` in `dist/`. The app is signed ad hoc (`scripts/mac-adhoc-sign.js`), not with an Apple Developer certificate. [docs/BUILD-ON-MAC.md](docs/BUILD-ON-MAC.md) walks through it step by step, including what to test.

Without a Mac, the **Mac build** workflow (`.github/workflows/mac.yml`) builds it on GitHub. Publishing a release runs it and attaches both `.dmg` files to the release; it can also be run by hand from the Actions tab, with a release tag or without one. These builds have accounts and sync turned off, because `js/sync-config.js` isn't in the repository.

### Android build

```bash
npm run setup:android    # once: installs a portable JDK 21 and the Android SDK in your user folder
npm run mobile:build     # builds dist/Motion.apk
npm run mobile:install   # optional: installs it on a phone connected with USB debugging
```

The APK is a debug build signed with the local debug key. An APK built on a different computer cannot be installed over it without uninstalling first.

### Accounts and sync setup

Builds without a Firebase project run with accounts and sync turned off. To enable them:

1. Create a project in the [Firebase console](https://console.firebase.google.com).
2. Under **Authentication → Sign-in method**, enable **Email/Password**.
3. Create a **Firestore Database** in production mode and publish these rules:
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
4. Register a **Web app** under Project settings. Copy `js/sync-config.example.js` to `js/sync-config.js` and fill in `apiKey` and `projectId`. These values identify the project and are not secret; the rules above keep each account's data private. `js/sync-config.js` is excluded from version control.
5. Rebuild the desktop and Android apps.

`node scripts/sync-check.js` verifies the setup by creating a temporary account, syncing two simulated devices through it and deleting it.

The Firebase free plan allows 50,000 reads and 20,000 writes a day across all accounts. Each running copy of Motion checks for changes once a minute, so the free plan supports roughly 15 to 20 people with the app open all day.

Versions before 2.1.0 linked devices with a shared `syncKey` instead of accounts. To migrate, create an account on the device with the most complete data first, which uploads it, then sign in on the other devices. Remove `syncKey` from `js/sync-config.js`; once all devices are updated, Anonymous sign-in and the old `spaces/...` rule can be removed from Firebase.

### Releasing

```bash
npm run release              # patch: 2.1.0 → 2.1.1
npm run release -- minor     # 2.1.0 → 2.2.0
npm run release -- major     # 2.1.0 → 3.0.0
npm run release -- current   # rebuild the current version
```

The release script updates the version in `package.json` and the Android project, runs the tests, builds the installer, portable executable and APK, and copies them to `Motion-releases/<version>/` beside the repository folder, together with `latest.yml` and the installer's `.blockmap`. Attach all five files to the GitHub release: installed copies read `latest.yml` from the latest release to find updates. Publishing the release starts the **Mac build** workflow, which adds the two Mac `.dmg` files to it a few minutes later. It stops before building if `js/sync-config.js` is missing a Firebase project or contains anything other than `apiKey` and `projectId`, because the file is bundled into the downloads.

## Development

### Tests

```bash
npm test
```

The test suites cover the scoring rules, streaks and repeat handling; two-device sync against a simulated server (offline edits, conflicts, undo and large uploads); accounts (sign-in, token refresh, forced sign-out and joining existing data to an account); alert scheduling; and saving, backing up and recovering the data file.

For a manual test that cannot affect real data or other devices, set `MOTION_DATA_FILE` to a copy of your data, `MOTION_USER_DATA` to an empty folder and `MOTION_NO_SYNC=1`.

### Project structure

| Path | Contents |
| --- | --- |
| `main.js`, `preload.js` | Electron main process, single-instance lock and the bridge to the page |
| `data-file.js` | Loading and saving `data.json`, with daily backups and recovery |
| `index.html`, `phone.html` | Desktop and phone app shells |
| `css/` | Design tokens for both themes, shared components and page styles |
| `js/engine.js` | Scoring, levels, streaks and the task lifecycle |
| `js/store.js` | Loading, saving, migrations, undo and change tracking |
| `js/platform.js` | Storage for Electron, Android and the browser preview |
| `js/auth.js` | Email and password accounts through the Firebase Auth REST API |
| `js/sync-core.js`, `js/sync.js`, `js/firestore.js`, `js/sync-client.js` | Merging, the sync loop, the Firestore REST client, and sign-in and sync scheduling |
| `js/alerts-core.js`, `js/alerts.js`, `js/mobile.js` | Android alerts and platform integration |
| `runners/background-main.js` | Android background sync while the app is closed |
| `connections.js`, `js/recall*.js`, `js/sources*.js`, `js/valtr-core.js`, `js/classroom-core.js` | Recall, Cipher and Google Classroom integrations |
| `js/ui.js`, `js/views/`, `js/app.js` | Shared UI components, desktop pages, navigation and shortcuts |
| `js/repeat-ui.js` | The repeat picker used on both desktop and phone |
| `updater.js`, `js/update-core.js`, `js/update-ui.js` | Update checks against GitHub releases and the update prompt |
| `tray.js` | The tray (menu bar on a Mac) icon, closing to it and starting at sign-in |
| `.github/workflows/mac.yml`, `scripts/mac-adhoc-sign.js`, `docs/BUILD-ON-MAC.md` | The Mac build on GitHub, its signing step, and a guide to building on a Mac |
| `js/phone/` | The phone interface |
| `android/`, `capacitor.config.json`, `scripts/` | Android project, build, setup and release scripts |
| `test/` | Node test suites |

## Contributing

Bug reports and pull requests are welcome. Please run `npm test` before opening a pull request.

## License

Motion is released under the [MIT License](LICENSE).
