# Building Motion on a Mac

This guide is for building and testing the Mac version of Motion yourself. It takes about 15 minutes the first time, most of it waiting for downloads. You don't need to know how to code: every step is a command to copy into Terminal.

Release builds come from GitHub (see [Releases](https://github.com/Arnax308/Motion/releases)), so you only need this to try a version before it's released, or if no Mac build is published yet.

## What you need

- A Mac with an Apple chip (M1 or newer) or an Intel processor, running macOS 10.15 Catalina or later.
- About 2 GB of free space.
- An internet connection.

To check which chip you have: Apple menu → **About This Mac**. "Chip: Apple M…" means an Apple chip; "Processor: … Intel …" means Intel.

## 1. Install the tools (once)

Open **Terminal** (press ⌘ Space, type `Terminal`, press Return).

**Apple's command line tools** (these include `git`, and `codesign`, which the build uses):

```sh
xcode-select --install
```

A window asks to install them: click **Install** and wait for it to finish. If Terminal says they're already installed, that's fine.

**Node.js 20:** download the **LTS** installer for macOS from [nodejs.org](https://nodejs.org/en/download) and run it. Then check it worked:

```sh
node -v
```

It should print `v20` or higher.

## 2. Get the code

```sh
cd ~/Documents
git clone https://github.com/Arnax308/Motion.git
cd Motion
npm ci
```

`npm ci` downloads everything Motion needs (a few hundred MB), so give it a few minutes.

## 3. Turn on sync (optional)

Without this step, Motion works fully but can't sign in or sync. To turn sync on, ask whoever shared Motion with you for the two values (an `apiKey` and a `projectId`), then run this with them filled in:

```sh
cat > js/sync-config.js <<'EOF'
window.MotionSyncConfig = {
  apiKey: 'PASTE-THE-API-KEY',
  projectId: 'PASTE-THE-PROJECT-ID'
};
EOF
```

This file stays on your Mac: git ignores it, so it's never uploaded.

## 4. Try it without building

```sh
npm start
```

Motion opens in a window. This is the quickest way to check something works. Press ⌘Q to quit.

## 5. Build the app

For your Mac's chip only (faster):

```sh
# Apple chip
npx electron-builder --mac dmg --arm64 --publish never

# Intel
npx electron-builder --mac dmg --x64 --publish never
```

Or both, as a release would:

```sh
npm run dist:mac
```

When it finishes, the files are in the `dist` folder:

- `Motion-<version>-mac-arm64.dmg`: for Apple chips
- `Motion-<version>-mac-x64.dmg`: for Intel

To open that folder in Finder:

```sh
open dist
```

## 6. Install it

1. Double-click the `.dmg` and drag **Motion** onto **Applications**.
2. Open Motion from Applications. It isn't signed with an Apple Developer certificate, so macOS stops it the first time:
   - **macOS 15 Sequoia and later:** click **Done**, then open **System Settings → Privacy & Security**, scroll down, and click **Open Anyway** next to Motion. Confirm with your password.
   - **Older macOS:** right-click (or Control-click) Motion in Applications, choose **Open**, then **Open** again.
3. If macOS instead says **"Motion is damaged and can't be opened"**, run this in Terminal, then open Motion again:

   ```sh
   xattr -cr /Applications/Motion.app
   ```

   This removes the "downloaded from the internet" flag. It happens with `.dmg` files downloaded from GitHub, not usually with ones you built yourself.

You only have to do this once per version.

## 7. What to test

Go through these and note anything that looks wrong or doesn't work:

- [ ] Motion opens and shows the first-run tour, and every tour step looks right.
- [ ] Adding, completing, rescheduling and deleting a task all work, and ⌘Z undoes.
- [ ] Clicking a task opens its details; the note, PP and repeat info show.
- [ ] Copy and paste (⌘C, ⌘V) work in the add-task box.
- [ ] Motion's icon appears in the menu bar at the top of the screen, and looks sharp.
- [ ] Closing the window (red button) keeps Motion in the menu bar, with a notification the first time. Clicking the menu bar icon shows **Open Motion**, **Add a task** and **Quit Motion**, and each one works.
- [ ] Clicking Motion in the Dock brings the window back.
- [ ] **Settings → Window:** turn on **Open Motion when you log in**, log out and back in, and check that Motion starts in the menu bar. Turn it off again afterwards if you don't want it.
- [ ] **Settings → Updates** shows the version and **Check now** answers without an error.
- [ ] With sync on: create an account or sign in, and check tasks appear on another device.
- [ ] Quitting with ⌘Q, or **Quit Motion** from the menu bar, really closes it.

## Sending feedback

Screenshots help most. For errors, run Motion from Terminal so its messages show:

```sh
/Applications/Motion.app/Contents/MacOS/Motion
```

Reproduce the problem, then copy what Terminal printed. The first line says where Motion keeps its data file (`Using Motion database file at: …`).

## Getting a newer version

```sh
cd ~/Documents/Motion
git pull
npm ci
```

Then build again (step 5). Your tasks are kept: they live in your user folder, not in the app.

## If something goes wrong

| Problem | Fix |
| --- | --- |
| `xcode-select: error` or `codesign: command not found` | The command line tools aren't installed: run `xcode-select --install`. |
| `npm ci` fails | Check `node -v` prints v20 or higher, then run `npm ci` again. |
| The build stops at the `.dmg` step | Close any open Motion `.dmg` windows (eject them in Finder) and build again. |
| `EACCES` or permission errors | Don't use `sudo`. Make sure the folder is in your user folder, e.g. `~/Documents/Motion`. |
| Motion opens but sign-in says sync isn't set up | Step 3 was skipped, or the values have a typo. Fix `js/sync-config.js` and build again. |
