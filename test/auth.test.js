const test = require('node:test');
const assert = require('node:assert/strict');
const { createAuth } = require('../js/auth.js');
const { createFirestoreTransport } = require('../js/firestore.js');

const config = { apiKey: 'key', projectId: 'proj' };

function memoryKv() {
  const map = new Map();
  return { map, get: async k => (map.has(k) ? map.get(k) : null), set: async (k, v) => { map.set(k, v); }, remove: async k => { map.delete(k); } };
}

// Stand-in for Firebase Auth's REST endpoints. accounts: email -> { uid, password }
function fakeFirebase() {
  const accounts = new Map();
  const calls = [];
  let refreshFails = null; // null, 'offline' or an error code like TOKEN_EXPIRED
  let issued = 0;
  const reply = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
  const fail = message => reply(400, { error: { code: 400, message } });
  const tokens = uid => ({ idToken: `id-${uid}-${++issued}`, refreshToken: `refresh-${uid}`, expiresIn: '3600' });

  async function fetchImpl(url, init) {
    calls.push({ url, init });
    const body = init.body && init.headers['Content-Type'] === 'application/json' ? JSON.parse(init.body) : init.body;
    if (url.includes('accounts:signUp')) {
      if (accounts.has(body.email)) return fail('EMAIL_EXISTS');
      if (body.password.length < 6) return fail('WEAK_PASSWORD : Password should be at least 6 characters');
      const uid = `uid${accounts.size + 1}`;
      accounts.set(body.email, { uid, password: body.password });
      return reply(200, Object.assign({ localId: uid, email: body.email }, tokens(uid)));
    }
    if (url.includes('accounts:signInWithPassword')) {
      const a = accounts.get(body.email);
      if (!a || a.password !== body.password) return fail('INVALID_LOGIN_CREDENTIALS');
      return reply(200, Object.assign({ localId: a.uid, email: body.email }, tokens(a.uid)));
    }
    if (url.includes('accounts:sendOobCode')) return reply(200, { email: body.email });
    if (url.includes('securetoken.googleapis.com')) {
      if (refreshFails === 'offline') throw new TypeError('fetch failed');
      if (refreshFails) return fail(refreshFails);
      const uid = /refresh-(\w+)/.exec(decodeURIComponent(body))[1];
      return reply(200, { id_token: `id-${uid}-${++issued}`, refresh_token: `refresh-${uid}`, expires_in: '3600' });
    }
    if (url.includes('firestore.googleapis.com')) return reply(200, url.endsWith(':runQuery') ? [] : {});
    throw new Error(`unexpected ${url}`);
  }
  return { accounts, calls, fetchImpl, setRefresh(v) { refreshFails = v; } };
}

function expire(kv) {
  const key = 'motion-account-proj';
  const saved = JSON.parse(kv.map.get(key));
  saved.expiresAt = Date.now() - 1000;
  kv.map.set(key, JSON.stringify(saved));
}

test('creating an account signs in and remembers it across restarts', async () => {
  const fb = fakeFirebase();
  const kv = memoryKv();
  const auth = createAuth(config, kv, fb.fetchImpl);
  assert.equal(await auth.current(), null);
  await assert.rejects(auth.token(), err => err.signedOut === true);

  const who = await auth.signIn(' sam@example.com ', 'secret1', { create: true });
  assert.deepEqual(who, { uid: 'uid1', email: 'sam@example.com' });
  assert.match(await auth.token(), /^id-uid1-/);

  const later = createAuth(config, kv, fb.fetchImpl); // the app restarting
  assert.deepEqual(await later.current(), { uid: 'uid1', email: 'sam@example.com' });
});

test('Firebase errors come back in words a person can act on', async () => {
  const fb = fakeFirebase();
  const auth = createAuth(config, memoryKv(), fb.fetchImpl);
  await assert.rejects(auth.signIn('a@example.com', '123', { create: true }), /at least 6 characters/);
  await auth.signIn('a@example.com', '123456', { create: true });
  await assert.rejects(auth.signIn('a@example.com', 'whatever', { create: true }), /already an account/);
  await assert.rejects(auth.signIn('a@example.com', 'wrong'), /Wrong email or password/);
  await assert.rejects(auth.signIn('nobody@example.com', 'wrong'), err => err.code === 'INVALID_LOGIN_CREDENTIALS');
});

test('an expired token is refreshed; going offline keeps the sign-in', async () => {
  const fb = fakeFirebase();
  const kv = memoryKv();
  const auth = createAuth(config, kv, fb.fetchImpl);
  await auth.signIn('sam@example.com', 'secret1', { create: true });
  const first = await auth.token();

  const restarted = () => createAuth(config, kv, fb.fetchImpl);
  expire(kv);
  fb.setRefresh('offline');
  const offline = restarted();
  await assert.rejects(offline.token(), err => !err.signedOut);
  assert.ok(await offline.current(), 'still signed in');

  fb.setRefresh(null);
  const back = restarted();
  const fresh = await back.token();
  assert.notEqual(fresh, first);
  assert.ok(JSON.parse(kv.map.get('motion-account-proj')).expiresAt > Date.now());
});

test('a sign-in Firebase has ended signs out instead of retrying forever', async () => {
  const fb = fakeFirebase();
  const kv = memoryKv();
  const auth = createAuth(config, kv, fb.fetchImpl);
  await auth.signIn('sam@example.com', 'secret1', { create: true });
  expire(kv);
  fb.setRefresh('TOKEN_EXPIRED');
  const restarted = createAuth(config, kv, fb.fetchImpl);
  await assert.rejects(restarted.token(), err => err.signedOut === true && /Sign in again/.test(err.message));
  assert.equal(await restarted.current(), null);
  assert.equal(kv.map.has('motion-account-proj'), false);
});

test('each account reads and writes only its own folder, with its own token', async () => {
  const fb = fakeFirebase();
  const auth = createAuth(config, memoryKv(), fb.fetchImpl);
  const transport = createFirestoreTransport(config, auth, fb.fetchImpl);
  await assert.rejects(transport.pull(null), err => err.signedOut === true);

  await auth.signIn('sam@example.com', 'secret1', { create: true });
  await transport.push([{ key: 'task:a', json: '{}', updated_at: 5, deleted: false, device: 'd1' }]);
  await transport.pull(null);
  const [commit, query] = fb.calls.filter(c => c.url.includes('firestore'));
  const write = JSON.parse(commit.init.body).writes[0];
  assert.match(write.update.name, /documents\/users\/uid1\/records\/task:a$/);
  assert.match(query.url, /documents\/users\/uid1:runQuery$/);
  assert.match(commit.init.headers.Authorization, /^Bearer id-uid1-/);

  await auth.signOut();
  await assert.rejects(transport.push([{ key: 'task:b', json: '{}', updated_at: 6 }]), err => err.signedOut === true);
});

test('a password reset email goes to the address typed', async () => {
  const fb = fakeFirebase();
  const auth = createAuth(config, memoryKv(), fb.fetchImpl);
  await auth.sendPasswordReset(' sam@example.com ');
  const call = fb.calls.find(c => c.url.includes('sendOobCode'));
  assert.deepEqual(JSON.parse(call.init.body), { requestType: 'PASSWORD_RESET', email: 'sam@example.com' });
});
