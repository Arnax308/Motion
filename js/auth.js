/* ==========================================================================
   MOTION ACCOUNTS — email and password sign-in through Firebase Auth's REST
   API, no SDK. Keeps the signed-in account (and its tokens) in a key-value
   store, refreshes the token when it runs out, and says who is signed in.
   Runs in the app, Node tests and the Android background runner.
   ========================================================================== */

(function (root) {
  // Firebase's error codes, in words a person can act on
  const MESSAGES = {
    EMAIL_EXISTS: 'There’s already an account with that email. Sign in instead.',
    EMAIL_NOT_FOUND: 'Wrong email or password.',
    INVALID_PASSWORD: 'Wrong email or password.',
    INVALID_LOGIN_CREDENTIALS: 'Wrong email or password.',
    INVALID_EMAIL: 'That doesn’t look like an email address.',
    MISSING_EMAIL: 'Enter your email.',
    MISSING_PASSWORD: 'Enter a password.',
    WEAK_PASSWORD: 'Use a password of at least 6 characters.',
    USER_DISABLED: 'This account has been turned off.',
    TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a few minutes and try again.',
    OPERATION_NOT_ALLOWED: 'Email sign-in isn’t turned on in this Firebase project yet.',
    PASSWORD_LOGIN_DISABLED: 'Email sign-in isn’t turned on in this Firebase project yet.'
  };

  // Refresh-token failures that mean the person has to sign in again
  const SIGNED_OUT_CODES = ['TOKEN_EXPIRED', 'USER_DISABLED', 'USER_NOT_FOUND', 'INVALID_REFRESH_TOKEN', 'INVALID_ID_TOKEN', 'PROJECT_NUMBER_MISMATCH'];

  function authKey(config) {
    return `motion-account-${config.projectId}`;
  }

  function signedOutError(message) {
    const err = new Error(message || 'Signed out');
    err.status = 401;
    err.signedOut = true;
    return err;
  }

  // kv: { get(key) -> Promise<string|null>, set(key, value) -> Promise, remove(key) -> Promise }
  function createAuth(config, kv, fetchImpl) {
    const doFetch = fetchImpl || ((...args) => fetch(...args));
    const key = authKey(config);
    let account; // undefined until read from kv; then null or { uid, email, idToken, refreshToken, expiresAt }

    async function post(url, body, form) {
      const res = await doFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
        body: form ? body : JSON.stringify(body)
      });
      const text = await res.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch (e) { /* non-JSON error page */ }
      if (!res.ok) {
        const raw = (json && json.error && json.error.message) || `HTTP ${res.status}`;
        // "WEAK_PASSWORD : Password should be at least 6 characters" -> WEAK_PASSWORD
        const code = String(raw).split(/[\s:]/)[0];
        const err = new Error(MESSAGES[code] || raw);
        err.status = res.status;
        err.code = code;
        throw err;
      }
      return json;
    }

    const identity = path => `https://identitytoolkit.googleapis.com/v1/accounts:${path}?key=${config.apiKey}`;

    async function load() {
      if (account !== undefined) return account;
      const saved = await kv.get(key);
      try { account = saved ? JSON.parse(saved) : null; } catch (e) { account = null; }
      if (account && !(account.uid && account.refreshToken)) account = null;
      return account;
    }

    async function store(next) {
      account = next;
      if (next) await kv.set(key, JSON.stringify(next));
      else await kv.remove(key);
    }

    function publicView(a) {
      return a ? { uid: a.uid, email: a.email } : null;
    }

    // create: true makes a new account instead of signing in to an existing one
    async function signIn(email, password, opts) {
      const r = await post(identity(opts && opts.create ? 'signUp' : 'signInWithPassword'), {
        email: String(email || '').trim(), password: String(password || ''), returnSecureToken: true
      });
      await store({
        uid: r.localId, email: r.email,
        idToken: r.idToken, refreshToken: r.refreshToken,
        expiresAt: Date.now() + Number(r.expiresIn) * 1000
      });
      return publicView(account);
    }

    async function sendPasswordReset(email) {
      await post(identity('sendOobCode'), { requestType: 'PASSWORD_RESET', email: String(email || '').trim() });
    }

    async function signOut() {
      await store(null);
    }

    // A fresh ID token for the signed-in account. Throws a signedOut error when there's none,
    // or when Firebase says the sign-in is no longer good (password changed, account deleted).
    async function token() {
      const a = await load();
      if (!a) throw signedOutError();
      if (a.expiresAt - Date.now() > 60 * 1000) return a.idToken;
      let r;
      try {
        r = await post(`https://securetoken.googleapis.com/v1/token?key=${config.apiKey}`,
          `grant_type=refresh_token&refresh_token=${encodeURIComponent(a.refreshToken)}`, true);
      } catch (e) {
        if (e.status && SIGNED_OUT_CODES.includes(e.code)) {
          await store(null);
          throw signedOutError('Your sign-in ran out. Sign in again to keep syncing.');
        }
        throw e; // offline or a passing server error: keep the account and try again later
      }
      if (account !== a) return token(); // signed out or switched while refreshing
      await store(Object.assign({}, a, {
        idToken: r.id_token, refreshToken: r.refresh_token || a.refreshToken,
        expiresAt: Date.now() + Number(r.expires_in) * 1000
      }));
      return account.idToken;
    }

    return {
      signIn,
      sendPasswordReset,
      signOut,
      token,
      current: async () => publicView(await load())
    };
  }

  const Auth = { createAuth, authKey, signedOutError, MESSAGES };
  root.Motion = root.Motion || {};
  root.Motion.Auth = Auth;
  if (typeof module !== 'undefined' && module.exports) module.exports = Auth;
})(typeof window !== 'undefined' ? window : globalThis);
