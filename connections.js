/* ==========================================================================
   CONNECTIONS (main process) — what Motion reads from your other apps.

   Valtr: reads rotation.json, which Valtr writes next to its vault (site names and rotation
   dates only). Only those fields are passed on to the page.

   Google Classroom: signs in with your own Google OAuth client (a "Desktop app" client JSON
   you choose in Settings) through the system browser, with PKCE and a one-off loopback port.
   Read-only scopes. The refresh token is kept in Motion's profile folder, encrypted with the
   OS keychain where available. Only courses where you are a *student* are fetched.
   ========================================================================== */

const { app, dialog, shell, safeStorage } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');

// ------------------------------------------------------------------ Valtr

function valtrFile() {
  if (process.env.VALTR_ROTATION_FILE) return path.resolve(process.env.VALTR_ROTATION_FILE);
  // The usual layout: Self_Apps/Motion next to Self_Apps/Password-Manager-ML-main/desktop
  return path.resolve(__dirname, '..', 'Password-Manager-ML-main', 'desktop', 'rotation.json');
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** rotation.json, cut down to what tasks need; null if Valtr hasn't written one. */
function valtrRotation() {
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(valtrFile(), 'utf8'));
  } catch (e) {
    return null;
  }
  if (!raw || raw.app !== 'valtr' || !Array.isArray(raw.passwords)) return null;
  return {
    app: 'valtr',
    written_at: typeof raw.written_at === 'string' ? raw.written_at : null,
    passwords: raw.passwords
      .filter(p => p && Number.isInteger(p.id) && typeof p.site === 'string' && DATE.test(p.due || ''))
      .map(p => ({ id: p.id, site: p.site.slice(0, 120), changed: DATE.test(p.changed || '') ? p.changed : null, due: p.due }))
  };
}

// ------------------------------------------------------------------ Google Classroom

const SCOPES = [
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.me.readonly'
];
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const API = 'https://classroom.googleapis.com/v1';
const SIGN_IN_TIMEOUT_MS = 5 * 60 * 1000;

function dir() {
  const d = path.join(app.getPath('userData'), 'classroom');
  fs.mkdirSync(d, { recursive: true });
  return d;
}
const clientPath = () => path.join(dir(), 'client.json');
const tokenPath = () => path.join(dir(), 'token.bin');

let access = null; // { token, expires }
let signInPending = null;
let lastError = null;

function readClient() {
  try {
    const j = JSON.parse(fs.readFileSync(clientPath(), 'utf8'));
    return j.client_id ? j : null;
  } catch (e) {
    return null;
  }
}

function readRefreshToken() {
  try {
    const buf = fs.readFileSync(tokenPath());
    const enc = buf[0] === 1;
    const body = buf.subarray(1);
    return enc ? safeStorage.decryptString(body) : body.toString('utf8');
  } catch (e) {
    return null;
  }
}

function writeRefreshToken(token) {
  const enc = safeStorage.isEncryptionAvailable();
  const body = enc ? safeStorage.encryptString(token) : Buffer.from(token, 'utf8');
  fs.writeFileSync(tokenPath(), Buffer.concat([Buffer.from([enc ? 1 : 0]), body]), { mode: 0o600 });
}

function status() {
  const client = readClient();
  return {
    configured: !!client,
    signedIn: !!client && !!readRefreshToken(),
    signingIn: !!signInPending,
    error: lastError
  };
}

/** Pick the OAuth client JSON (Google Cloud > Credentials > OAuth client, type Desktop app). */
async function pickClient(win) {
  const r = await dialog.showOpenDialog(win, {
    title: 'Choose your Google OAuth client file',
    properties: ['openFile'],
    filters: [{ name: 'OAuth client (JSON)', extensions: ['json'] }]
  });
  if (r.canceled || !r.filePaths[0]) return status();
  let j;
  try {
    j = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
  } catch (e) {
    lastError = 'That file isn’t JSON.';
    return status();
  }
  const c = j.installed || j.web || j;
  if (!c || !c.client_id || !c.client_secret) {
    lastError = 'That isn’t an OAuth client file: it should have a client_id and client_secret (from Google Cloud > Credentials).';
    return status();
  }
  if (!j.installed) {
    lastError = 'That OAuth client isn’t a “Desktop app” one. Create a Desktop app client in Google Cloud > Credentials and choose that file.';
    return status();
  }
  fs.writeFileSync(clientPath(), JSON.stringify({ client_id: c.client_id, client_secret: c.client_secret }), { mode: 0o600 });
  try { fs.unlinkSync(tokenPath()); } catch (e) { /* none */ }
  access = null;
  lastError = null;
  return status();
}

const b64url = buf => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function page(title, text) {
  return `<!doctype html><meta charset="utf-8"><title>Motion</title>
<body style="font:15px system-ui;margin:15vh auto;max-width:28em;text-align:center;color:#222">
<h2>${title}</h2><p>${text}</p></body>`;
}

/** Sign in through the system browser. Resolves once Google redirects back (or it times out). */
function signIn() {
  const client = readClient();
  if (!client) return Promise.resolve(status());
  if (signInPending) return signInPending;
  const verifier = b64url(crypto.randomBytes(32));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const state = b64url(crypto.randomBytes(16));

  signInPending = new Promise(resolve => {
    let done = false;
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname !== '/callback') { res.writeHead(404).end(); return; }
      if (done || url.searchParams.get('state') !== state) {
        res.writeHead(400, { 'Content-Type': 'text/html' }).end(page('Something went wrong', 'Go back to Motion and try again.'));
        return;
      }
      done = true;
      const code = url.searchParams.get('code');
      const err = url.searchParams.get('error');
      try {
        if (!code) throw new Error(err === 'access_denied' ? 'Sign-in was cancelled.' : `Google said: ${err || 'no code'}`);
        const port = server.address().port;
        const r = await fetch(TOKEN_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code, code_verifier: verifier, grant_type: 'authorization_code',
            client_id: client.client_id, client_secret: client.client_secret,
            redirect_uri: `http://127.0.0.1:${port}/callback`
          })
        });
        const j = await r.json();
        if (!r.ok || !j.refresh_token) throw new Error(j.error_description || j.error || 'Google didn’t return a refresh token.');
        writeRefreshToken(j.refresh_token);
        access = { token: j.access_token, expires: Date.now() + (j.expires_in - 60) * 1000 };
        lastError = null;
        res.writeHead(200, { 'Content-Type': 'text/html' }).end(page('Motion is connected to Google Classroom', 'You can close this tab.'));
      } catch (e) {
        lastError = e.message;
        res.writeHead(200, { 'Content-Type': 'text/html' }).end(page('Couldn’t connect', e.message.replace(/</g, '&lt;')));
      }
      finish();
    });
    const timer = setTimeout(() => {
      if (!done) lastError = 'Sign-in timed out. Try again.';
      finish();
    }, SIGN_IN_TIMEOUT_MS);
    function finish() {
      clearTimeout(timer);
      server.close();
      signInPending = null;
      resolve(status());
    }
    server.on('error', e => { lastError = e.message; finish(); });
    server.listen(0, '127.0.0.1', () => {
      const q = new URLSearchParams({
        client_id: client.client_id,
        redirect_uri: `http://127.0.0.1:${server.address().port}/callback`,
        response_type: 'code',
        scope: SCOPES.join(' '),
        access_type: 'offline',
        prompt: 'consent',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state
      });
      shell.openExternal(`${AUTH_URL}?${q}`);
    });
  });
  return signInPending;
}

async function signOut() {
  const token = readRefreshToken();
  try { fs.unlinkSync(tokenPath()); } catch (e) { /* none */ }
  access = null;
  lastError = null;
  if (token) {
    try {
      await fetch(REVOKE_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token }), signal: AbortSignal.timeout(8000) });
    } catch (e) { /* offline: the token is gone from here anyway */ }
  }
  return status();
}

async function accessToken() {
  if (access && access.expires > Date.now()) return access.token;
  const client = readClient();
  const refresh = readRefreshToken();
  if (!client || !refresh) return null;
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: client.client_id, client_secret: client.client_secret, refresh_token: refresh, grant_type: 'refresh_token' }),
    signal: AbortSignal.timeout(15000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.error === 'invalid_grant') { // revoked, or expired (a "Testing" consent screen's tokens last 7 days)
      try { fs.unlinkSync(tokenPath()); } catch (e) { /* none */ }
      throw new Error('Google signed Motion out. Sign in again.');
    }
    throw new Error(j.error_description || j.error || `Google token error ${r.status}`);
  }
  access = { token: j.access_token, expires: Date.now() + (j.expires_in - 60) * 1000 };
  return access.token;
}

async function get(pathAndQuery, token) {
  const r = await fetch(`${API}${pathAndQuery}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = (j.error && j.error.message) || `Classroom error ${r.status}`;
    if (r.status === 403 && /has not been used|disabled/i.test(msg)) {
      throw new Error('The Google Classroom API isn’t turned on in that OAuth client’s Google Cloud project.');
    }
    throw new Error(msg);
  }
  return j;
}

async function all(base, key, token, maxPages) {
  const out = [];
  let pageToken = '';
  for (let i = 0; i < (maxPages || 5); i++) {
    const sep = base.includes('?') ? '&' : '?';
    const j = await get(`${base}${sep}pageSize=100${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`, token);
    out.push(...(j[key] || []));
    if (!j.nextPageToken) break;
    pageToken = j.nextPageToken;
  }
  return out;
}

/** Courses you're a student in, their assignments, and your submissions. null if not signed in. */
async function classroomSnapshot() {
  try {
    const token = await accessToken();
    if (!token) return null;
    const courses = await all('/courses?studentId=me&courseStates=ACTIVE', 'courses', token);
    const snap = { courses: [], work: [], submissions: [], fetched_at: new Date().toISOString() };
    for (const c of courses) {
      snap.courses.push({ id: c.id, name: c.name });
      const cid = encodeURIComponent(c.id);
      const work = await all(`/courses/${cid}/courseWork?courseWorkStates=PUBLISHED&orderBy=dueDate%20desc`, 'courseWork', token, 2);
      for (const w of work) {
        snap.work.push({ id: w.id, courseId: c.id, title: w.title, dueDate: w.dueDate || null, dueTime: w.dueTime || null, alternateLink: w.alternateLink || null });
      }
      const subs = await all(`/courses/${cid}/courseWork/-/studentSubmissions?userId=me`, 'studentSubmissions', token, 3);
      for (const s of subs) {
        snap.submissions.push({ courseId: c.id, courseWorkId: s.courseWorkId, state: s.state, updateTime: s.updateTime || null });
      }
    }
    lastError = null;
    return snap;
  } catch (e) {
    lastError = e.message;
    return { error: e.message };
  }
}

function register(ipcMain, getWindow) {
  ipcMain.handle('valtr:rotation', () => valtrRotation());
  ipcMain.handle('classroom:status', () => status());
  ipcMain.handle('classroom:pick-client', () => pickClient(getWindow()));
  ipcMain.handle('classroom:sign-in', () => signIn());
  ipcMain.handle('classroom:sign-out', () => signOut());
  ipcMain.handle('classroom:snapshot', () => classroomSnapshot());
}

module.exports = { register, valtrRotation, valtrFile, classroomSnapshot, status };
