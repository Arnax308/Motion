// Bumps the version everywhere, builds the Windows installer, the portable exe and the APK,
// and gathers them in Motion-releases/<version>/ next to the repo folder, ready to attach to a
// GitHub release.
//   npm run release             -> patch (2.1.0 -> 2.1.1)
//   npm run release -- minor    -> 2.2.0
//   npm run release -- major    -> 3.0.0
//   npm run release -- current  -> rebuild the current version without bumping
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const kind = process.argv[2] || 'patch';
if (!['patch', 'minor', 'major', 'current'].includes(kind)) {
  console.error('Usage: npm run release -- [patch|minor|major|current]');
  process.exit(1);
}
const run = cmd => execSync(cmd, { cwd: ROOT, stdio: 'inherit' });

// Everything in sync-config.js ships inside the downloads, so check it before building:
// without a Firebase project nobody could sign in, and a leftover syncKey from before
// accounts would let anyone who unpacks the app read the old shared sync data.
const configFile = path.join(ROOT, 'js', 'sync-config.js');
const sandbox = { window: {} };
try {
  vm.runInNewContext(fs.readFileSync(configFile, 'utf8'), sandbox);
} catch (e) {
  console.error(`Couldn't read js/sync-config.js (${e.message}). Copy js/sync-config.example.js and fill it in.`);
  process.exit(1);
}
const config = sandbox.window.MotionSyncConfig;
if (!config || !config.apiKey || !config.projectId) {
  console.error('js/sync-config.js has no Firebase apiKey and projectId, so accounts and sync would be off in this release.');
  process.exit(1);
}
const extra = Object.keys(config).filter(k => !['apiKey', 'projectId'].includes(k));
if (extra.length) {
  console.error(`js/sync-config.js has ${extra.join(', ')}, which would ship inside the downloads. Remove ${extra.length === 1 ? 'it' : 'them'} (only apiKey and projectId are needed).`);
  process.exit(1);
}

if (kind !== 'current') {
  run(`npm version ${kind} --no-git-tag-version`);
}
const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

// Android: versionName follows package.json; versionCode must go up for phones to accept the update
const gradleFile = path.join(ROOT, 'android', 'app', 'build.gradle');
let gradle = fs.readFileSync(gradleFile, 'utf8');
if (kind !== 'current') gradle = gradle.replace(/versionCode (\d+)/, (m, n) => `versionCode ${Number(n) + 1}`);
gradle = gradle.replace(/versionName "[^"]*"/, `versionName "${version}"`);
fs.writeFileSync(gradleFile, gradle);
console.log(`\nMotion is v${version} (Android ${/versionCode (\d+)/.exec(gradle)[1]}). Building...\n`);

run('npm test');
run('npm run dist:win');
run('npm run mobile:build');

// Next to the main checkout (like Folio-releases), also when this runs in a git worktree
let repoDir = ROOT;
try {
  const gitDir = execSync('git rev-parse --path-format=absolute --git-common-dir', { cwd: ROOT }).toString().trim();
  repoDir = path.dirname(gitDir);
} catch (e) { /* not a git checkout: use this folder */ }
const out = path.join(repoDir, '..', 'Motion-releases', version);
fs.mkdirSync(out, { recursive: true });
const files = [
  [path.join('dist', `Motion-Setup-${version}.exe`), `Motion-Setup-${version}.exe`],
  [path.join('dist', `Motion-Portable-${version}.exe`), `Motion-Portable-${version}.exe`],
  [path.join('dist', 'Motion.apk'), `Motion-${version}-android.apk`],
  // What installed copies read to update themselves (see updater.js): attach these too
  [path.join('dist', 'latest.yml'), 'latest.yml'],
  [path.join('dist', `Motion-Setup-${version}.exe.blockmap`), `Motion-Setup-${version}.exe.blockmap`]
];
for (const [from, to] of files) fs.copyFileSync(path.join(ROOT, from), path.join(out, to));

console.log(`\nRelease files for v${version} are in ${out}:`);
files.forEach(([, to]) => console.log(`  ${to}`));
console.log(`\nOn GitHub: Releases > Draft a new release, tag v${version}, and attach all ${files.length} files.`);
console.log('latest.yml and the .blockmap are what installed copies check for updates: without them, nobody gets this version automatically.');
